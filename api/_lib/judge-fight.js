// Server-side core of /api/verdict: validates the fighters, asks Claude for a
// verdict and checks it. Kept apart from the route handler so the Stage 5 test
// matchups (scripts/run-judge-matchups.js) can call it directly.

import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { JUDGE_SYSTEM_PROMPT, buildJudgeUserMessage, cleanFighterName } from '../_prompts/judge.js'
import { verdictSchema } from '../_schemas/verdict.js'
import { validateFighters, validateName, nameKey, SAME_FIGHTER_ERROR } from '../../src/lib/validation.js'

const MODEL = 'claude-opus-5-5'

// Bad input from the client: the route answers 400 with this message.
export class FightInputError extends Error {
  name = 'FightInputError'
}

// No usable verdict came back: the route answers 502 and the UI shows Try again.
// `reason` is for server logs only; it never goes to the client.
export class VerdictFailure extends Error {
  name = 'VerdictFailure'
  constructor(reason) {
    super("The judge couldn't reach a verdict. Try again.")
    this.reason = reason
  }
}

// Validates and cleans both names. Returns the cleaned names sent to Claude.
export function prepareFighters(rawA, rawB) {
  if (typeof rawA !== 'string' || typeof rawB !== 'string') {
    throw new FightInputError('Send two fighter names.')
  }

  const raw = validateFighters(rawA, rawB)
  if (raw.a || raw.b) throw new FightInputError(raw.a || raw.b)
  if (raw.same) throw new FightInputError(SAME_FIGHTER_ERROR)

  // Re-check after cleaning: stripping < and > can shorten a name, or make two
  // names identical ("<Goku>" vs "Goku"), and then z.enum would accept either.
  const a = cleanFighterName(rawA)
  const b = cleanFighterName(rawB)
  const lengthError = validateName(a) || validateName(b)
  if (lengthError) throw new FightInputError(lengthError)
  if (nameKey(a) === nameKey(b)) throw new FightInputError(SAME_FIGHTER_ERROR)

  return { a, b }
}

// --- Output checks -----------------------------------------------------------

// Any 6-word run copied from the system prompt counts as a leak. Long enough
// that normal fight talk won't match, and needs no phrase list to maintain.
const LEAK_RUN = 6
const words = (text) => text.toLowerCase().match(/[a-z0-9']+/g) ?? []
const runs = (list) => {
  const out = []
  for (let i = 0; i + LEAK_RUN <= list.length; i++) out.push(list.slice(i, i + LEAK_RUN).join(' '))
  return out
}
const PROMPT_RUNS = new Set(runs(words(JUDGE_SYSTEM_PROMPT)))

export function looksLikePromptLeak(reasoning) {
  return runs(words(reasoning)).some((run) => PROMPT_RUNS.has(run))
}

// The prompt asks for 2–4 sentences; allow some slack before rejecting.
const MAX_SENTENCES = 6
const MAX_CHARS = 900

export function countSentences(text) {
  return text.split(/[.!?]+(?:\s+|$)/).filter((s) => s.trim()).length
}

export function isTooLong(reasoning) {
  return reasoning.length > MAX_CHARS || countSentences(reasoning) > MAX_SENTENCES
}

// --- Claude call -------------------------------------------------------------

let client
const getClient = () => (client ??= new Anthropic({ timeout: 45_000, maxRetries: 1 }))

export async function judgeFight(rawA, rawB) {
  const { a, b } = prepareFighters(rawA, rawB)
  const schema = verdictSchema(a, b)

  let response
  try {
    response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      // A short, fun verdict doesn't need deep thinking; low keeps it fast.
      output_config: { effort: 'low', format: betaZodOutputFormat(schema) },
      // If a safety classifier declines, retry on a fallback model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: JUDGE_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildJudgeUserMessage(a, b) }],
    })
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      throw new VerdictFailure(`Anthropic API ${error.status ?? 'connection'} error: ${error.message}`)
    }
    // Thrown by the zod helper when the output doesn't match the schema.
    throw new VerdictFailure(`Unparseable verdict: ${error.message}`)
  }

  if (response.stop_reason === 'refusal') {
    throw new VerdictFailure(`Refused (${response.stop_details?.category ?? 'no category'})`)
  }
  if (response.stop_reason === 'max_tokens') {
    throw new VerdictFailure('Hit max_tokens')
  }

  // Validate again on the server, explicitly, whatever the helper returned.
  const parsed = schema.safeParse(response.parsed_output)
  if (!parsed.success) throw new VerdictFailure(`Schema mismatch: ${parsed.error.message}`)

  const verdict = { winner: parsed.data.winner, reasoning: parsed.data.reasoning.trim() }
  if (looksLikePromptLeak(verdict.reasoning)) throw new VerdictFailure('Reasoning looks like a prompt leak')
  if (isTooLong(verdict.reasoning)) throw new VerdictFailure('Reasoning too long')

  return verdict
}
