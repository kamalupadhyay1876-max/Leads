import { hasDb, one, databaseErrorSummary } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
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
  return Response.json({
    ok: database === 'postgres',
    app: 'leads',
    database,
    time: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
