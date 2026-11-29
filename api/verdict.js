// POST /api/verdict  { fighterA, fighterB }  ->  200 { winner, reasoning }
//                                              400 { error }  bad input
//                                              502 { error }  no valid verdict (UI shows Try again)

import { judgeFight, FightInputError, VerdictFailure } from './_lib/judge-fight.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Use POST.' })
  }

  const { fighterA, fighterB } = req.body ?? {}

  try {
    const verdict = await judgeFight(fighterA, fighterB)
    return res.status(200).json(verdict)
  } catch (error) {
    if (error instanceof FightInputError) {
      return res.status(400).json({ error: error.message })
    }
    if (error instanceof VerdictFailure) {
      console.error('Verdict failed:', error.reason)
      return res.status(502).json({ error: error.message })
    }
    console.error('Verdict crashed:', error)
    return res.status(502).json({ error: "The judge couldn't reach a verdict. Try again." })
  }
}
