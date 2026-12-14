import { hasDb, one, databaseErrorSummary } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  let database = 'not configured'
  if (hasDb()) {
    try {
      const row = await one<{ ok: number }>('select 1 as ok')
      database = row?.ok === 1 ? 'postgres' : 'postgres (unreachable)'
    } catch (error) {
      // Diagnostics go to private deployment logs; the public endpoint stays low-information.
      console.error('[health] database probe failed', databaseErrorSummary(error))
      database = 'postgres (unreachable)'
    }
  }
  const includeRouteProbe = new URL(req.url).searchParams.get('probe') === 'login'
  let loginRoute: { status: number | null; location: string | null; middlewarePass: boolean; error?: string } | undefined
  if (includeRouteProbe) {
    try {
      // This loopback request bypasses Railway's public edge but exercises the same Next.js route.
      // Manual redirect mode is essential: we want to observe one response, never follow a loop.
      const port = process.env.PORT ?? '8080'
      const response = await fetch(`http://127.0.0.1:${port}/login`, {
        method: 'GET',
        redirect: 'manual',
        cache: 'no-store',
        headers: { 'x-leads-internal-route-probe': '1' },
        signal: AbortSignal.timeout(3000),
      })
      loginRoute = {
        status: response.status,
        location: response.headers.get('location'),
        middlewarePass: response.headers.get('x-leads-middleware-pass') === '1',
      }
      await response.body?.cancel()
    } catch {
      loginRoute = { status: null, location: null, middlewarePass: false, error: 'loopback_probe_failed' }
    }
  }
  return Response.json({
    ok: database === 'postgres',
    app: 'leads',
    database,
    time: new Date().toISOString(),
    ...(loginRoute ? { loginRoute } : {}),
  })
}
