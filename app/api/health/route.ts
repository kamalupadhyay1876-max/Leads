import { hasDb, one } from '@/lib/db'
import { getAppSecret } from '@/lib/app-secrets'

export const dynamic = 'force-dynamic'

export async function GET() {
  let database = 'not configured'
  let dbError: string | undefined
  if (hasDb()) {
    try {
      const row = await one<{ ok: number }>('select 1 as ok')
      database = row?.ok === 1 ? 'postgres' : 'postgres (unreachable)'
    } catch (e) {
      database = 'postgres (unreachable)'
      dbError = e instanceof Error ? (e as Error & { code?: string }).code ?? e.message.slice(0, 120) : 'unknown'
    }
  }
  const [google, meta, whatsapp, redisUrl, redisToken, resend] = await Promise.all([
    getAppSecret('GOOGLE_CLIENT_ID'), getAppSecret('META_APP_ID'), getAppSecret('WHATSAPP_VERIFY_TOKEN'),
    getAppSecret('REDIS_URL'), getAppSecret('REDIS_TOKEN'), getAppSecret('RESEND_API_KEY'),
  ])
  return Response.json({
    ok: database === 'postgres',
    app: 'leads',
    database,
    ...(dbError ? { databaseError: dbError } : {}),
    encryption: process.env.ENCRYPTION_KEY ? 'configured' : 'missing',
    google: google || process.env.GOOGLE_CLIENT_ID ? 'configured' : 'not set',
    meta: meta || process.env.META_APP_ID ? 'configured' : 'not set',
    whatsapp: whatsapp || process.env.WHATSAPP_VERIFY_TOKEN ? 'configured' : 'not set',
    rateLimit: (redisUrl && redisToken) || (process.env.REDIS_URL && process.env.REDIS_TOKEN) ? 'redis' : 'memory (per process)',
    mail: resend || process.env.RESEND_API_KEY || process.env.MAIL_WEBHOOK_URL ? 'configured' : 'not set (password reset links are returned to the operator)',
    time: new Date().toISOString(),
  })
}
