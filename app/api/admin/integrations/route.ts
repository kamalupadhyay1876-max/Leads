import { getPlatformAdmin } from '@/lib/platform-admin'
import { APP_SECRET_KEYS, saveAppSecret, deleteAppSecret, listAppSecrets, type AppSecretKey } from '@/lib/app-secrets'
import { clientIp, fail, guard, json } from '@/lib/http'
import { q } from '@/lib/db'
import { encryptionReady } from '@/lib/crypto'

export const dynamic = 'force-dynamic'

export async function GET() {
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Only the platform Super Admin can manage global integrations.')
  const rows = await listAppSecrets()
  const saved = new Map((rows ?? []).map((row) => [row.key, row]))
  return json({
    encryptionReady: encryptionReady(),
    credentials: APP_SECRET_KEYS.map((key) => ({
      key,
      configured: saved.has(key) || Boolean(process.env[key]),
      hint: saved.get(key)?.secret_hint ?? (process.env[key] ? 'Configured on server' : ''),
      updatedAt: saved.get(key)?.updated_at ?? null,
      source: saved.has(key) ? 'app' : process.env[key] ? 'server' : 'none',
    })),
  })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Only the platform Super Admin can manage global integrations.')
  if (!encryptionReady()) return fail(503, 'encryption_unavailable', 'The server encryption key is missing. Credentials cannot be stored safely.')
  const body = await req.json().catch(() => null) as { key?: string; value?: string } | null
  if (!body || !APP_SECRET_KEYS.includes(body.key as AppSecretKey) || typeof body.value !== 'string' || !body.value.trim() || body.value.length > 4096) {
    return fail(422, 'invalid_credential', 'Choose a supported credential and enter a value up to 4096 characters.')
  }
  const key = body.key as AppSecretKey
  const value = body.value.trim()
  if (key === 'REDIS_URL') {
    try {
      const url = new URL(value)
      if (url.protocol !== 'https:' || !url.hostname.endsWith('.upstash.io')) throw new Error('invalid')
    } catch {
      return fail(422, 'invalid_redis_url', 'Use the HTTPS REST URL from an Upstash Redis database.')
    }
  }
  await saveAppSecret(key, value)
  await q("insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,'platform.integration_secret_saved','platform_setting',$2,$3)",[admin.userId,key,JSON.stringify({ ip: clientIp(req) })])
  return json({ ok: true, key, note: 'Credential encrypted and saved. The value will not be shown again.' })
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Only the platform Super Admin can manage global integrations.')
  const key = new URL(req.url).searchParams.get('key')
  if (!key || !APP_SECRET_KEYS.includes(key as AppSecretKey)) return fail(422, 'invalid_credential', 'Choose a supported credential.')
  await deleteAppSecret(key as AppSecretKey)
  await q("insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,'platform.integration_secret_revoked','platform_setting',$2,$3)",[admin.userId,key,JSON.stringify({ ip: clientIp(req) })])
  return json({ ok: true })
}
