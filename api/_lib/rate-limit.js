// Per-IP rate limit: 1 fight every 3 minutes. One fight uses at most 1 verdict
// and 2 images, so each IP gets exactly that per window. Verdict and images run
// in parallel, so they're counted separately instead of in order.
//
// Storage: Upstash Redis (KV_REST_API_URL / KV_REST_API_TOKEN, added by the
// Vercel Marketplace integration). Without them, local dev uses an in-memory
// store, while a Vercel deployment refuses fights (fails closed) so a missing
// config can never mean unlimited API spend.

import { Redis } from '@upstash/redis'

export const FIGHT_WINDOW_SECONDS = 180
export const IMAGES_PER_WINDOW = 2
const WINDOW_MS = FIGHT_WINDOW_SECONDS * 1000

// The limiter isn't configured on a deployment: the route answers 503.
export class RateLimitUnavailable extends Error {
  name = 'RateLimitUnavailable'
}

// The client's IP. On Vercel, x-forwarded-for is set by the platform (any
// client-sent value is overwritten), so its first entry is the real client.
export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for']
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
  return first || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown'
}

const secondsLeft = (ms) => Math.max(1, Math.ceil(ms / 1000))

// --- Stores --------------------------------------------------------------------
// Each store has the same three operations:
//   claim(key)      -> { ok, msLeft }   one-per-window slot (SET NX with expiry)
//   release(key)    -> gives a claimed slot back
//   count(key)      -> { count, msLeft } increments a per-window counter

// Atomic: increment, start the window on the first hit, return count and time left.
const COUNT_SCRIPT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('PTTL', KEYS[1])}`

function redisStore(redis) {
  return {
    async claim(key) {
      const ok = await redis.set(key, 1, { nx: true, px: WINDOW_MS })
      if (ok) return { ok: true, msLeft: WINDOW_MS }
      const ttl = await redis.pttl(key)
      return { ok: false, msLeft: ttl > 0 ? ttl : WINDOW_MS }
    },
    async release(key) {
      await redis.del(key)
    },
    async count(key) {
      const [count, ttl] = await redis.eval(COUNT_SCRIPT, [key], [WINDOW_MS])
      return { count, msLeft: ttl > 0 ? ttl : WINDOW_MS }
    },
  }
}

// Dev only: one Node process, so a Map is shared storage enough.
function memoryStore() {
  const entries = new Map() // key -> { value, expiresAt }
  const live = (key) => {
    const entry = entries.get(key)
    if (entry && entry.expiresAt > Date.now()) return entry
    entries.delete(key)
    return null
  }
  return {
    async claim(key) {
      const entry = live(key)
      if (entry) return { ok: false, msLeft: entry.expiresAt - Date.now() }
      entries.set(key, { value: 1, expiresAt: Date.now() + WINDOW_MS })
      return { ok: true, msLeft: WINDOW_MS }
    },
    async release(key) {
      entries.delete(key)
    },
    async count(key) {
      const entry = live(key) ?? { value: 0, expiresAt: Date.now() + WINDOW_MS }
      entry.value += 1
      entries.set(key, entry)
      return { count: entry.value, msLeft: entry.expiresAt - Date.now() }
    },
  }
}

let store
function getStore() {
  if (store) return store
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token, VERCEL_ENV } = process.env
  if (url && token) {
    store = redisStore(new Redis({ url, token }))
  } else if (VERCEL_ENV === 'production' || VERCEL_ENV === 'preview') {
    throw new RateLimitUnavailable('Rate limit storage is not configured')
  } else {
    store = memoryStore()
  }
  return store
}

// Wraps store errors (e.g. Redis unreachable) so routes fail closed with a 503.
async function run(operation) {
  try {
    return await operation(getStore())
  } catch (error) {
    if (error instanceof RateLimitUnavailable) throw error
    throw new RateLimitUnavailable(`Rate limit storage failed: ${error.message}`)
  }
}

// --- Public API ------------------------------------------------------------------

// Claims this IP's fight for the window. Returns { ok, retryAfter } in seconds:
// when ok, retryAfter is the cooldown before the next fight.
export async function takeFightSlot(ip) {
  const { ok, msLeft } = await run((s) => s.claim(`rl:fight:${ip}`))
  return { ok, retryAfter: secondsLeft(msLeft) }
}

// Gives the fight back, so a failed verdict doesn't cost the player a cooldown.
export async function releaseFightSlot(ip) {
  await run((s) => s.release(`rl:fight:${ip}`))
}

// Counts one image against this IP's allowance for the window.
export async function takeImageSlot(ip) {
  const { count, msLeft } = await run((s) => s.count(`rl:image:${ip}`))
  return { ok: count <= IMAGES_PER_WINDOW, retryAfter: secondsLeft(msLeft) }
}

// Sends the standard 429 answer.
export function sendRateLimited(res, retryAfter, error) {
  res.setHeader('Retry-After', String(retryAfter))
  return res.status(429).json({ error, retryAfter })
}
