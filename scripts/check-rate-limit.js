// Checks the rate limiter and the routes' 429 answers, without calling Claude
// or OpenAI. Uses Upstash Redis when KV_REST_API_URL / KV_REST_API_TOKEN are
// set, otherwise the in-memory dev store. Test keys use a random fake IP and
// are cleaned up.
//
//   npm run check:limit

import {
  takeFightSlot, releaseFightSlot, takeImageSlot, getClientIp,
  FIGHT_WINDOW_SECONDS, IMAGES_PER_WINDOW,
} from '../api/_lib/rate-limit.js'
import verdictHandler from '../api/verdict.js'
import imageHandler from '../api/image.js'

const usingRedis = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
console.log(`Store: ${usingRedis ? 'Upstash Redis' : 'in-memory (dev)'}\n`)

let failed = 0
const report = (pass, label) => {
  if (!pass) failed++
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}`)
}

const ip = `test-${Math.random().toString(36).slice(2, 10)}`

// Fight slot: first claim ok, second blocked with time left, release frees it.
const first = await takeFightSlot(ip)
report(first.ok && first.retryAfter === FIGHT_WINDOW_SECONDS, `first fight allowed, cooldown ${first.retryAfter}s`)
const second = await takeFightSlot(ip)
report(!second.ok && second.retryAfter > 0 && second.retryAfter <= FIGHT_WINDOW_SECONDS,
  `second fight blocked, retry in ${second.retryAfter}s`)
await releaseFightSlot(ip)
const afterRelease = await takeFightSlot(ip)
report(afterRelease.ok, 'a released fight can be taken again (failed verdicts cost nothing)')

// Images: 2 per window, the 3rd blocked.
const images = []
for (let i = 0; i <= IMAGES_PER_WINDOW; i++) images.push(await takeImageSlot(ip))
report(images.slice(0, IMAGES_PER_WINDOW).every((r) => r.ok), `${IMAGES_PER_WINDOW} images allowed per window`)
report(!images[IMAGES_PER_WINDOW].ok && images[IMAGES_PER_WINDOW].retryAfter > 0,
  `image ${IMAGES_PER_WINDOW + 1} blocked, retry in ${images[IMAGES_PER_WINDOW].retryAfter}s`)

// Routes answer 429 for this IP now, before any API call is made.
const call = async (handler, body) => {
  const out = { headers: {} }
  const res = {
    setHeader: (k, v) => { out.headers[k] = v },
    status(code) { out.status = code; return this },
    json(data) { out.body = data; return this },
  }
  await handler({ method: 'POST', headers: { 'x-forwarded-for': `${ip}, 10.0.0.1` }, body }, res)
  return out
}
const verdict = await call(verdictHandler, { fighterA: 'Goku', fighterB: 'Superman' })
report(verdict.status === 429 && verdict.body.retryAfter > 0 && verdict.headers['Retry-After'],
  `/api/verdict answers 429 with retryAfter ${verdict.body?.retryAfter}`)
const image = await call(imageHandler, { name: '10 cows' })
report(image.status === 429 && image.body.retryAfter > 0, `/api/image answers 429 with retryAfter ${image.body?.retryAfter}`)
const bad = await call(verdictHandler, { fighterA: 'Go', fighterB: 'Superman' })
report(bad.status === 400, 'bad input still gets 400 during a cooldown (checked first)')

// IP parsing.
report(getClientIp({ headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } }) === '1.2.3.4', 'uses the first x-forwarded-for entry')
report(getClientIp({ headers: { 'x-real-ip': '5.6.7.8' } }) === '5.6.7.8', 'falls back to x-real-ip')

// Clean up the test keys.
if (usingRedis) {
  const { Redis } = await import('@upstash/redis')
  const redis = new Redis({ url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN })
  await redis.del(`rl:fight:${ip}`, `rl:image:${ip}`)
}

if (failed) {
  console.error(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAll rate limit checks passed')
