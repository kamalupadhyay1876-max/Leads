import { hasDb, one, pool } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  let database = 'not configured'
  if (hasDb()) {
    try {
      const row = await one<{ ok: number }>('select 1 as ok')
      database = row?.ok === 1 ? 'postgres' : 'postgres (unreachable)'
    } catch {
      database = 'postgres (unreachable)'
    }
  }
  return Response.json({
    ok: database === 'postgres',
    app: 'leads',
    database,
    encryption: process.env.ENCRYPTION_KEY ? 'configured' : 'missing',
    google: process.env.GOOGLE_CLIENT_ID ? 'configured' : 'not set',
    meta: process.env.META_APP_ID ? 'configured' : 'not set',
    whatsapp: process.env.WHATSAPP_VERIFY_TOKEN ? 'configured' : 'not set',
    rateLimit: process.env.REDIS_URL ? 'redis' : 'memory (per process — single instance only)',
    // capacity, for the operator rather than the customer
    ...(hasDb() ? { poolStats: (() => { try { const p = pool(); return { total: p.totalCount, idle: p.idleCount, waiting: p.waitingCount } } catch { return null } })() } : {}),
    storage: process.env.DATA_DIR ? 'bundled Postgres (data in ' + process.env.DATA_DIR + ')' : 'external DATABASE_URL',
    // least privilege: a web app should not be connected as a superuser
    ...(hasDb() ? { databaseRole: await one<{ rolsuper: boolean }>(`select rolsuper from pg_roles where rolname = current_user`).then((row) => row?.rolsuper ? 'superuser — create a limited role' : 'limited').catch(() => 'unknown') } : {}),
    mail: process.env.RESEND_API_KEY || process.env.MAIL_WEBHOOK_URL ? 'configured' : 'not set (password reset links are returned to the operator)',
    time: new Date().toISOString(),
  })
}
