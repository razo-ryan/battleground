// Real API client: calls the Vercel functions in api/. Same signatures and
// result shapes as mock.js, so the UI can't tell them apart.

import { RateLimitError, VerdictError } from './errors.js'

async function post(path, body, timeoutMs) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const data = await response.json().catch(() => ({}))
  return { ok: response.ok, status: response.status, data }
}

const rateLimited = ({ status, data }) =>
  status === 429 ? new RateLimitError(Number(data.retryAfter) || 180, data.error || undefined) : null

// Returns { winner, reasoning, cooldownSeconds }. Throws RateLimitError when
// this player must wait, and VerdictError on any other failure (Try again).
export async function getVerdict(fighterA, fighterB) {
  let result
  try {
    result = await post('/api/verdict', { fighterA, fighterB }, 60_000)
  } catch {
    throw new VerdictError("Couldn't reach the judge. Check your connection and try again.")
  }

  const limit = rateLimited(result)
  if (limit) throw limit
  const { ok, data } = result
  if (!ok) throw new VerdictError(data.error || undefined)
  if (typeof data.winner !== 'string' || typeof data.reasoning !== 'string') throw new VerdictError()
  return { winner: data.winner, reasoning: data.reasoning, cooldownSeconds: Number(data.cooldownSeconds) || 0 }
}

// Returns { status: 'ok', image } or { status: 'refused' }. Throws
// RateLimitError when the art allowance is used up, and Error on any other
// failure; the fight flow treats both as a refusal and shows the placeholder.
export async function generateImage(name) {
  const result = await post('/api/image', { name }, 150_000)
  const limit = rateLimited(result)
  if (limit) throw limit
  const { ok, status, data } = result
  if (!ok) throw new Error(`Image request failed (${status}): ${data.error ?? 'no details'}`)
  if (data.status === 'refused') return { status: 'refused' }
  if (data.status === 'ok' && typeof data.image === 'string') return { status: 'ok', image: data.image }
  throw new Error('Image response was malformed')
}
