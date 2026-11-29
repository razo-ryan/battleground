// Checks /api/image's core. Offline refusal-detection checks first (free), then
// real generations for the names given (each costs a few cents), saved as .webp
// files in .image-check/ so you can look at them.
//
//   npm run test:image -- "Goku" "10 cows"

import { mkdirSync, writeFileSync } from 'node:fs'
import OpenAI from 'openai'
import { generateCardArt, isRefusal, ImageInputError } from '../api/_lib/card-art.js'

let failed = 0
const report = (pass, label) => {
  if (!pass) failed++
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}`)
}

console.log('Offline checks\n')

const badRequest = (code, message) => new OpenAI.BadRequestError(400, { code, message }, message, new Headers())
report(isRefusal(badRequest('moderation_blocked', 'Your request was rejected by the safety system.')), 'moderation_blocked counts as a refusal')
report(isRefusal(badRequest(null, 'Your request was rejected as a result of our safety system.')), 'safety-system wording without a code counts as a refusal')
report(!isRefusal(badRequest('invalid_size', 'Invalid size.')), 'other 400s are not refusals')
report(!isRefusal(new Error('network down')), 'non-API errors are not refusals')

const rejects = async (name) => generateCardArt(name).then(() => false, (e) => e instanceof ImageInputError)
report(await rejects('Go'), 'rejects a name under 3 characters')
report(await rejects('A'.repeat(21)), 'rejects a name over 20 characters')
report(await rejects(undefined), 'rejects a missing name')

const names = process.argv.slice(2)
if (names.length) {
  if (!process.env.OPENAI_API_KEY) {
    console.error('\nOPENAI_API_KEY is not set. Run with: npm run test:image -- "Name"')
    process.exit(1)
  }
  mkdirSync('.image-check', { recursive: true })
  console.log(`\nGenerating ${names.length} image(s)\n`)

  await Promise.all(names.map(async (name) => {
    const started = Date.now()
    try {
      const result = await generateCardArt(name)
      const secs = ((Date.now() - started) / 1000).toFixed(1)
      if (result.status === 'refused') return report(true, `${name}: refused (${secs}s)`)
      const bytes = Buffer.from(result.image.split(',')[1], 'base64')
      const file = `.image-check/${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.webp`
      writeFileSync(file, bytes)
      report(true, `${name}: ${(bytes.length / 1024).toFixed(0)}KB in ${secs}s -> ${file}`)
    } catch (error) {
      report(false, `${name}: ${error.reason ?? error.message}`)
    }
  }))
}

if (failed) {
  console.error(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAll checks passed')
