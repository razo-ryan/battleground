// Server-side core of /api/image: validates the name and asks OpenAI for card art.
// Returns the same shapes as the mock generateImage, so the UI doesn't change:
//   { status: 'ok', image: 'data:image/webp;base64,...' }  or  { status: 'refused' }

import OpenAI from 'openai'
import { buildImagePrompt } from '../_prompts/image.js'
import { validateName } from '../../src/lib/validation.js'

const MODEL = 'gpt-image-2'
// 5:7, the card ratio. Both sides divisible by 16, as the API requires. The
// browser crops and compresses to ~300×420 on save, so this leaves headroom.
const SIZE = '720x1008'
const QUALITY = 'medium'

// Bad input from the client: the route answers 400 with this message.
export class ImageInputError extends Error {
  name = 'ImageInputError'
}

// Something other than a refusal went wrong: the route answers 502.
// The UI treats that as a refusal too, so the fight still completes.
export class ImageFailure extends Error {
  name = 'ImageFailure'
  constructor(reason) {
    super("Couldn't generate the card art.")
    this.reason = reason
  }
}

// Error codes OpenAI uses when its safety system declines a prompt.
const REFUSAL_CODES = new Set([
  'moderation_blocked',
  'content_policy_violation',
  'image_content_policy_violation',
  'bio_policy',
])

export function isRefusal(error) {
  if (!(error instanceof OpenAI.BadRequestError)) return false
  if (REFUSAL_CODES.has(error.code)) return true
  // Older responses carry no code; fall back to the wording.
  return /safety system|content polic|moderation/i.test(error.message ?? '')
}

let client
const getClient = () => (client ??= new OpenAI({ timeout: 120_000, maxRetries: 1 }))

export async function generateCardArt(rawName) {
  if (typeof rawName !== 'string') throw new ImageInputError('Send a fighter name.')
  const nameError = validateName(rawName)
  if (nameError) throw new ImageInputError(nameError)

  let response
  try {
    response = await getClient().images.generate({
      model: MODEL,
      prompt: buildImagePrompt(rawName),
      size: SIZE,
      quality: QUALITY,
      output_format: 'webp',
      output_compression: 80,
      n: 1,
    })
  } catch (error) {
    if (isRefusal(error)) return { status: 'refused' }
    if (error instanceof OpenAI.APIError) {
      throw new ImageFailure(`OpenAI API ${error.status ?? 'connection'} error (${error.code ?? 'no code'}): ${error.message}`)
    }
    throw new ImageFailure(error.message)
  }

  const b64 = response.data?.[0]?.b64_json
  if (!b64) throw new ImageFailure('No image in the response')
  return { status: 'ok', image: `data:image/webp;base64,${b64}` }
}
