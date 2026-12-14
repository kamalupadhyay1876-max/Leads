import { request as httpRequest } from 'node:http'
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
      // Use raw node:http, not global fetch: a platform proxy/dispatcher may route fetch
      // back through the public edge and make a supposed loopback test circular.
      const port = Number(process.env.PORT ?? 8080)
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('invalid local port')
      loginRoute = await new Promise((resolve, reject) => {
        const request = httpRequest({
          hostname: '127.0.0.1',
          port,
          path: '/login',
          method: 'GET',
          headers: { 'x-leads-internal-route-probe': '1' },
        }, (response) => {
          const result = {
            status: response.statusCode ?? 0,
            location: typeof response.headers.location === 'string' ? response.headers.location : null,
            middlewarePass: response.headers['x-leads-middleware-pass'] === '1',
          }
          response.resume()
          resolve(result)
        })
        request.setTimeout(2500, () => request.destroy(new Error('local login probe timed out')))
        request.on('error', reject)
        request.end()
      })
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
