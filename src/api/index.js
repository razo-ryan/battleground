// The API layer the UI calls. Components import from here only.
//
//   getVerdict(fighterA, fighterB) -> Promise<{ winner, reasoning, cooldownSeconds }>
//                                     throws VerdictError, or RateLimitError (retryAfter seconds)
//   generateImage(name)            -> Promise<{ status: 'ok', image } | { status: 'refused' }>
//                                     throws RateLimitError when the art allowance is used up
//
// Uses the real /api/* functions, except in local dev started with
// `npm run dev:mock` (VITE_USE_MOCKS=true), which uses the mocks and shows the
// mock failure panel. Production builds always use the real functions.

import * as mock from './mock.js'
import * as real from './real.js'

export const USING_MOCKS = import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true'

const api = USING_MOCKS ? mock : real

export const getVerdict = (fighterA, fighterB) => api.getVerdict(fighterA, fighterB)
export const generateImage = (name) => api.generateImage(name)

export { VerdictError, RateLimitError } from './errors.js'
export { mockSettings } from './mockSettings.js'
