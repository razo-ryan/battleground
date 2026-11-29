// POST /api/verdict  { fighterA, fighterB }
//   200 { winner, reasoning, cooldownSeconds }   cooldownSeconds: wait before the next fight
//   400 { error }                                bad input (checked before the rate limit)
//   429 { error, retryAfter }                    this IP already fought in the last 3 minutes
//   502 { error }                                no valid verdict (UI shows Try again; the fight isn't counted)
//   503 { error }                                rate limit storage unavailable (fails closed)

import { judgeFight, prepareFighters, FightInputError, VerdictFailure } from './_lib/judge-fight.js'
import {
  getClientIp, takeFightSlot, releaseFightSlot, sendRateLimited, RateLimitUnavailable,
} from './_lib/rate-limit.js'

const GENERIC_FAILURE = "The judge couldn't reach a verdict. Try again."

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Use POST.' })
  }

  const { fighterA, fighterB } = req.body ?? {}

  // Bad input never costs a fight.
  try {
    prepareFighters(fighterA, fighterB)
  } catch (error) {
    if (error instanceof FightInputError) return res.status(400).json({ error: error.message })
    throw error
  }

  const ip = getClientIp(req)
  let slot
  try {
    slot = await takeFightSlot(ip)
  } catch (error) {
    if (!(error instanceof RateLimitUnavailable)) throw error
    console.error('Rate limit unavailable:', error.message)
    return res.status(503).json({ error: 'Fights are paused for a moment. Try again soon.' })
  }
  if (!slot.ok) return sendRateLimited(res, slot.retryAfter, 'You can fight again soon.')

  try {
    const verdict = await judgeFight(fighterA, fighterB)
    return res.status(200).json({ ...verdict, cooldownSeconds: slot.retryAfter })
  } catch (error) {
    // No verdict, no cooldown: give the slot back so Try again works straight away.
    await releaseFightSlot(ip).catch((e) => console.error('Could not release fight slot:', e.message))
    if (error instanceof VerdictFailure) {
      console.error('Verdict failed:', error.reason)
      return res.status(502).json({ error: error.message })
    }
    console.error('Verdict crashed:', error)
    return res.status(502).json({ error: GENERIC_FAILURE })
  }
}
