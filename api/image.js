// POST /api/image  { name }
//   200 { status: 'ok', image }   art as a data URL
//   200 { status: 'refused' }     UI shows the placeholder
//   400 { error }                 bad input (checked before the rate limit)
//   429 { error, retryAfter }     this IP used its 2 images for the current 3-minute window
//   502 { error }                 other failure (UI shows the placeholder too)
//   503 { error }                 rate limit storage unavailable (fails closed)

import { generateCardArt, ImageInputError, ImageFailure } from './_lib/card-art.js'
import { getClientIp, takeImageSlot, sendRateLimited, RateLimitUnavailable } from './_lib/rate-limit.js'
import { validateName } from '../src/lib/validation.js'

// Image generation can take a while; give it room past Vercel's default.
export const config = { maxDuration: 120 }

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Use POST.' })
  }

  // Bad input never costs an image.
  const name = req.body?.name
  const nameError = typeof name === 'string' ? validateName(name) : 'Send a fighter name.'
  if (nameError) return res.status(400).json({ error: nameError })

  let slot
  try {
    slot = await takeImageSlot(getClientIp(req))
  } catch (error) {
    if (!(error instanceof RateLimitUnavailable)) throw error
    console.error('Rate limit unavailable:', error.message)
    return res.status(503).json({ error: 'Art is paused for a moment. Try again soon.' })
  }
  if (!slot.ok) return sendRateLimited(res, slot.retryAfter, 'New art is on cooldown.')

  try {
    const result = await generateCardArt(name)
    return res.status(200).json(result)
  } catch (error) {
    if (error instanceof ImageInputError) {
      return res.status(400).json({ error: error.message })
    }
    if (error instanceof ImageFailure) {
      console.error('Image failed:', error.reason)
      return res.status(502).json({ error: error.message })
    }
    console.error('Image crashed:', error)
    return res.status(502).json({ error: "Couldn't generate the card art." })
  }
}
