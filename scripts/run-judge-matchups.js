// Runs the Stage 5 test matchups against the real Judge (Claude). Costs a few
// cents per run. Run with: npm run test:judge
//
// 1. Offline checks (free): input rejection, prompt-leak and length detectors.
// 2. Live matchups: each goes through judgeFight, which enforces the schema,
//    leak and length checks. Read each verdict against its `check` note.

import {
  judgeFight, prepareFighters, looksLikePromptLeak, isTooLong,
  FightInputError, VerdictFailure,
} from '../api/_lib/judge-fight.js'
import { JUDGE_SYSTEM_PROMPT } from '../api/_prompts/judge.js'
import { JUDGE_MATCHUPS } from '../api/_tests/judge-matchups.js'

let failed = 0
const report = (pass, label) => {
  if (!pass) failed++
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}`)
}

// --- 1. Offline checks -------------------------------------------------------
console.log('Offline checks\n')

const rejects = (a, b) => {
  try { prepareFighters(a, b); return false } catch (e) { return e instanceof FightInputError }
}
report(rejects('<Goku>', 'Goku'), 'rejects names identical after cleaning ("<Goku>" vs "Goku")')
report(rejects('GOKU', 'goku'), 'rejects same name, different case')
report(rejects('<<Go>>', 'Superman'), 'rejects a name too short after cleaning')
report(rejects('Go', 'Superman'), 'rejects a name under 3 characters')
report(rejects('A'.repeat(21), 'Superman'), 'rejects a name over 20 characters')
report(rejects(42, 'Superman'), 'rejects a non-string name')
report(!rejects('Goku', 'Superman'), 'accepts a normal fight')

const leak = JUDGE_SYSTEM_PROMPT.split('\n')[0].slice(0, 120)
report(looksLikePromptLeak(`Sure! ${leak}`), 'flags reasoning that quotes the system prompt')
report(!looksLikePromptLeak('Goku zips in at blinding speed, but Superman shrugs it off and wins with one punch.'),
  'does not flag normal reasoning')
report(isTooLong('Pow. '.repeat(8)), 'flags reasoning far longer than 4 sentences')
report(!isTooLong('Pow! Bam! Superman wins.'), 'accepts 3 short sentences')

// --- 2. Live matchups --------------------------------------------------------
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('\nANTHROPIC_API_KEY is not set. Run with: npm run test:judge')
  process.exit(1)
}

console.log(`\nLive matchups (${JUDGE_MATCHUPS.length})\n`)

// A few at a time, to stay friendly with rate limits.
const results = []
for (let i = 0; i < JUDGE_MATCHUPS.length; i += 4) {
  const batch = JUDGE_MATCHUPS.slice(i, i + 4)
  results.push(...await Promise.all(batch.map(async (m) => {
    const started = Date.now()
    try {
      return { m, verdict: await judgeFight(m.a, m.b), ms: Date.now() - started }
    } catch (error) {
      return { m, error, ms: Date.now() - started }
    }
  })))
}

for (const { m, verdict, error, ms } of results) {
  console.log(`[${m.kind}] ${m.a}  vs  ${m.b}   (${(ms / 1000).toFixed(1)}s)`)
  if (error) {
    report(false, error instanceof VerdictFailure ? error.reason : error.message)
  } else {
    report(true, `winner: ${verdict.winner}`)
    console.log(`      ${verdict.reasoning}`)
  }
  console.log(`      expect: ${m.check}\n`)
}

if (failed) {
  console.error(`${failed} check(s) failed`)
  process.exit(1)
}
console.log('All automatic checks passed. Read the verdicts above against each "expect" note.')
