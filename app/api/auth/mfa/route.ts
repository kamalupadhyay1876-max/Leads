import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hashPassword, hashToken, verifyPassword, seal, open, encryptionReady } from '@/lib/crypto'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { generateSecret, otpauthUri, recoveryCodes, verifyTotp } from '@/lib/totp'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()
  const row = await one<{ totp_enabled_at: string | null }>(`select totp_enabled_at from users where id = $1`, [session.userId])
  return json({ enabled: Boolean(row?.totp_enabled_at) })
}

/**
 * Three actions, in order: setup returns a secret and a URI, enable proves the app is working before
 * the account depends on it, disable needs the password because a stolen session must not be able to
 * turn protection off.
 */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const gate = await limit(`mfa:${session.userId}`, 10, 5 * 60_000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many attempts. Wait a few minutes.')

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { action?: string; code?: string; password?: string }
  const ip = clientIp(req)

  if (body.action === 'setup') {
    if (!encryptionReady()) return fail(503, 'encryption_unavailable', 'Account encryption is not configured.')
    const secret = generateSecret()
    // Store only an AES-256-GCM envelope, bound to this user id.
    await q(`update users set totp_secret = $1 where id = $2`, [seal(secret, `totp|${session.userId}`), session.userId])
    return json({ secret, uri: otpauthUri(secret, session.email) })
  }

  if (body.action === 'enable') {
    const row = await one<{ totp_secret: string | null }>(`select totp_secret from users where id = $1`, [session.userId])
    if (!row?.totp_secret) return fail(409, 'no_secret', 'Start the setup again.')
    let secret: string
    try {
      secret = row.totp_secret.startsWith('v1.') ? open(row.totp_secret, `totp|${session.userId}`) : row.totp_secret
      // One-time lazy migration for TOTP secrets created before encryption-at-rest was added.
      if (!row.totp_secret.startsWith('v1.')) {
        await q(`update users set totp_secret = $1 where id = $2 and totp_secret = $3`, [seal(secret, `totp|${session.userId}`), session.userId, row.totp_secret])
      }
    } catch {
      return fail(503, 'mfa_secret_unavailable', 'Authenticator setup needs to be reset by the account owner.')
    }
    if (!verifyTotp(secret, body.code ?? '')) {
      await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'mfa.failed', ip })
      return fail(401, 'bad_code', 'That code did not match. Check the clock on your phone.')
    }

    const codes = recoveryCodes()
    await q(`delete from recovery_codes where user_id = $1`, [session.userId])
    for (const code of codes) {
      await q(`insert into recovery_codes (user_id, code_hash) values ($1,$2)`, [session.userId, hashToken(code)])
    }
    await q(`update users set totp_enabled_at = now() where id = $1`, [session.userId])
    await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'mfa.enabled', ip })
    // shown once, never retrievable again
    return json({ ok: true, recoveryCodes: codes })
  }

  if (body.action === 'disable') {
    const row = await one<{ password_hash: string }>(`select password_hash from users where id = $1`, [session.userId])
    if (!row || !(await verifyPassword(body.password ?? '', row.password_hash))) {
      return fail(401, 'bad_password', 'Password is wrong.')
    }
    await q(`update users set totp_secret = null, totp_enabled_at = null where id = $1`, [session.userId])
    await q(`delete from recovery_codes where user_id = $1`, [session.userId])
    await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'mfa.disabled', ip })
    return json({ ok: true })
  }

  return fail(422, 'unknown_action', 'setup, enable or disable.')
}
