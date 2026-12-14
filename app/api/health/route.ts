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
  let loginRoute: Record<string, unknown> | undefined
  if (includeRouteProbe) {
    const port = Number(process.env.PORT ?? 8080)
    const probes = [
      { name: 'loginLoopback', path: '/login', host: `127.0.0.1:${port}`, proto: 'http' },
      { name: 'homeLoopback', path: '/', host: `127.0.0.1:${port}`, proto: 'http' },
      { name: 'signupLoopback', path: '/signup', host: `127.0.0.1:${port}`, proto: 'http' },
      { name: 'appLoopback', path: '/app', host: `127.0.0.1:${port}`, proto: 'http' },
    ]
    try {
      const canonical = new URL(process.env.APP_URL ?? '')
      probes.push({ name: 'loginCanonical', path: '/login', host: canonical.host, proto: canonical.protocol.slice(0, -1) })
    } catch {
      // The loopback-only result remains useful if APP_URL is not configured.
    }

    const results: Record<string, unknown> = {}
    for (const probe of probes) {
      try {
        if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('invalid local port')
        const result = await new Promise<Record<string, unknown>>((resolve, reject) => {
          const request = httpRequest({
            hostname: '127.0.0.1',
            port,
            path: probe.path,
            method: 'GET',
            headers: {
              host: probe.host,
              'x-forwarded-host': probe.host,
              'x-forwarded-proto': probe.proto,
              'x-leads-internal-route-probe': probe.name,
            },
          }, (response) => {
            const headers = response.headers
            const details = {
              status: response.statusCode ?? 0,
              location: typeof headers.location === 'string' ? headers.location : null,
              middlewarePass: headers['x-leads-middleware-pass'] === '1',
              middlewareNext: headers['x-middleware-next'] ?? null,
              middlewareRedirect: headers['x-middleware-redirect'] ?? null,
              middlewareRewrite: headers['x-middleware-rewrite'] ?? null,
              matchedPath: headers['x-nextjs-matched-path'] ?? null,
              contentType: headers['content-type'] ?? null,
              server: headers.server ?? null,
              routePath: typeof headers['x-leads-original-path'] === 'string' ? headers['x-leads-original-path'] : null,
            }
            response.resume()
            resolve(details)
          })
          request.setTimeout(2500, () => request.destroy(new Error('local login probe timed out')))
          request.on('error', reject)
          request.end()
        })
        results[probe.name] = result
      } catch {
        results[probe.name] = { status: null, error: 'loopback_probe_failed' }
      }
    }
    loginRoute = results
  }
  return Response.json({
    ok: database === 'postgres',
    app: 'leads',
    database,
    time: new Date().toISOString(),
    ...(loginRoute ? { loginRoute } : {}),
  })
}
