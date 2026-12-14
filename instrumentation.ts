/**
 * Server-side safety net. Next calls this for anything that escapes a route handler, so a crash is
 * logged with a digest instead of vanishing into a blank 500.
 */
export async function register() {
  // this hook also runs in the Edge runtime (middleware), where `process.on` does not exist.
  // Registering there took the whole site down with "process.on is not a function".
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason instanceof Error ? reason.message : reason)
  })
  process.on('uncaughtException', (error) => {
    console.error('[uncaughtException]', error.message)
  })
}

export async function onRequestError(error: unknown, request: { path?: string; method?: string }, context: { routerKind?: string }) {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`[request-error] ${request.method ?? '?'} ${request.path ?? '?'} (${context.routerKind ?? 'route'}): ${message}`)
}
