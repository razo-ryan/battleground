// Thrown by getVerdict when no valid verdict comes back. The UI shows a Try again button.
export class VerdictError extends Error {
  constructor(message = "The judge couldn't reach a verdict. Try again.") {
    super(message)
    this.name = 'VerdictError'
  }
}

// Thrown by getVerdict or generateImage when the server's rate limit says wait.
// retryAfter is in seconds. The UI shows the cooldown timer instead of an error.
export class RateLimitError extends Error {
  constructor(retryAfter, message = 'You can fight again soon.') {
    super(message)
    this.name = 'RateLimitError'
    this.retryAfter = retryAfter
  }
}
