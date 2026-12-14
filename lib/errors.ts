/**
 * One error type, one mapping to HTTP, one stable code per failure.
 *
 * The rule from the skills: the user gets "what happened + what to do" and never a stack trace;
 * the log gets the original error with a request id so the two can be matched.
 */
export type ErrorCode =
  | 'validation' | 'unauthorised' | 'forbidden' | 'not_found' | 'conflict'
  | 'plan_limit' | 'rate_limited' | 'needs_credentials' | 'external_failed' | 'not_configured' | 'unknown'

export class AppError extends Error {
  code: ErrorCode
  status: number
  hint?: string
  fields?: Record<string, string>

  constructor(code: ErrorCode, message: string, options: { status?: number; hint?: string; fields?: Record<string, string> } = {}) {
    super(message)
    this.code = code
    this.status = options.status ?? statusFor(code)
    this.hint = options.hint
    this.fields = options.fields
  }
}

export const statusFor = (code: ErrorCode): number => {
  switch (code) {
    case 'validation': return 422
    case 'unauthorised': return 401
    case 'forbidden': return 403
    case 'not_found': return 404
    case 'conflict': return 409
    case 'plan_limit': return 402
    case 'rate_limited': return 429
    case 'needs_credentials': return 409
    case 'external_failed': return 502
    case 'not_configured': return 503
    default: return 500
  }
}

/** Postgres error codes mapped to something a person can act on. */
export function fromPostgres(error: unknown): AppError {
  const value = error as { code?: string; constraint?: string; message?: string }
  switch (value?.code) {
    case '23505': // unique_violation
      return new AppError('conflict', value.constraint?.includes('utr') ? 'That reference has already been submitted.' : 'That already exists.')
    case '23503': // foreign_key_violation
      return new AppError('validation', 'Something this depends on does not exist.', { hint: 'Reload the page and try again.' })
    case '23502': // not_null_violation
      return new AppError('validation', 'A required field was missing.')
    case '57014': // query_canceled (statement_timeout)
      return new AppError('external_failed', 'That took too long and was stopped.', { hint: 'Try a narrower filter.' })
    case '40001': // serialization_failure
    case '40P01': // deadlock_detected
      return new AppError('conflict', 'Two changes collided. Try again.')
    default:
      return new AppError('unknown', 'Something went wrong on our side.')
  }
}

export const isAppError = (error: unknown): error is AppError => error instanceof AppError
