// POST /api/image  { name }  ->  200 { status: 'ok', image }   art as a data URL
//                                200 { status: 'refused' }     UI shows the placeholder
//                                400 { error }                 bad input
//                                502 { error }                 other failure (UI shows the placeholder too)

import { generateCardArt, ImageInputError, ImageFailure } from './_lib/card-art.js'

// Image generation can take a while; give it room past Vercel's default.
export const config = { maxDuration: 120 }

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Use POST.' })
  }

  try {
    const result = await generateCardArt(req.body?.name)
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
