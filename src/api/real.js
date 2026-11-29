// Real API client: calls the Vercel functions in api/. Same signatures and
// result shapes as mock.js, so the UI can't tell them apart.

import { VerdictError } from './errors.js'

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

// Returns { winner, reasoning }. Throws VerdictError on any failure, so the UI
// shows its message with a Try again button.
export async function getVerdict(fighterA, fighterB) {
  let result
  try {
    result = await post('/api/verdict', { fighterA, fighterB }, 60_000)
  } catch {
    throw new VerdictError("Couldn't reach the judge. Check your connection and try again.")
  }

  const { ok, data } = result
  if (!ok) throw new VerdictError(data.error || undefined)
  if (typeof data.winner !== 'string' || typeof data.reasoning !== 'string') throw new VerdictError()
  return { winner: data.winner, reasoning: data.reasoning }
}

// Returns { status: 'ok', image } or { status: 'refused' }. Other failures
// throw; the fight flow treats those as a refusal and shows the placeholder.
export async function generateImage(name) {
  const { ok, status, data } = await post('/api/image', { name }, 150_000)
  if (!ok) throw new Error(`Image request failed (${status}): ${data.error ?? 'no details'}`)
  if (data.status === 'refused') return { status: 'refused' }
  if (data.status === 'ok' && typeof data.image === 'string') return { status: 'ok', image: data.image }
  throw new Error('Image response was malformed')
}
