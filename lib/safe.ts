import { randomUUID } from 'node:crypto'
import { AppError, fromPostgres, isAppError } from './errors'

/**
 * Every API handler goes through this. It turns any throw into a JSON body with a stable code, logs
 * the original with a request id, and never leaks a stack trace to the browser.
 */
export function safe<T extends unknown[]>(handler: (...args: T) => Promise<Response>) {
  return async (...args: T): Promise<Response> => {
    const requestId = randomUUID().slice(0, 8)
    try {
      const response = await handler(...args)
      // a bare 500 with an HTML body is the thing this wrapper exists to prevent
      if (response.status >= 500) {
        const body = await response.clone().text().catch(() => '')
        if (!body.trim().startsWith('{')) {
          return Response.json({ error: { code: 'unknown', message: 'Something went wrong on our side.', requestId } }, { status: response.status })
        }
      }
      return response
    } catch (problem) {
      const error = isAppError(problem) ? problem : fromPostgres(problem)
      if (!isAppError(problem)) console.error(`[api ${requestId}]`, problem)
      return Response.json({
        error: {
          code: error.code,
          message: error.message,
          ...(error.hint ? { hint: error.hint } : {}),
          ...(error.fields ? { fields: error.fields } : {}),
          requestId,
        },
      }, { status: (error as AppError).status })
    }
  }
}

/** Retry only what is safe to repeat, with backoff, three attempts at most. */
export async function withRetry<T>(label: string, run: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await run()
    } catch (problem) {
      lastError = problem
      if (attempt === attempts) break
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 1)))
    }
  }
  console.error(`[retry ${label}] gave up after ${attempts}:`, lastError)
  throw lastError
}
