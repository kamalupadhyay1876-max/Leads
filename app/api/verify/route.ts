import { audit } from '@/lib/audit'
import { hashToken } from '@/lib/crypto'
import { hasDb, tx } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, safe } from '@/lib/http'
import { limit } from '@/lib/ratelimit'

export const dynamic = 'force-dynamic'

/** Single use, 24 hours. A token is hashed at rest, so a database leak does not hand out accounts. */
async function postVerify(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  // input is validated before infrastructure: a missing token is the caller's mistake, not a
  // configuration detail they should be able to probe
  const token = new URL(req.url).searchParams.get('token')
  if (!token) return fail(422, 'missing_token', 'That link is incomplete.')
  const ip = clientIp(req)
  const gate = await limit(`verify:${ip}`, 10, 10 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many verification attempts. Try again later.')
  if (!hasDb()) return notConfigured()

  // Consume the token and verify the address in one transaction. Concurrent clicks cannot both win.
  const verified = await tx(async (client) => {
    const row = (await client.query(
      `update email_verifications set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning user_id`,
      [hashToken(token)],
    )).rows[0] as { user_id: string } | undefined
    if (!row) return null
    await client.query(`update users set email_verified_at = now() where id = $1`, [row.user_id])

    // A configured platform-admin email becomes privileged only after mailbox ownership is proven.
    const adminEmail = (process.env.PLATFORM_ADMIN_EMAIL ?? '').trim().toLowerCase()
    let promoted = false
    if (adminEmail) {
      const result = await client.query(
        `update users set is_platform_admin = true
          where id = $1 and lower(email) = $2 and email_verified_at is not null
          returning id`,
        [row.user_id, adminEmail],
      )
      promoted = result.rows.length > 0
    }
    return { userId: row.user_id, promoted }
  })
  if (!verified) return fail(400, 'bad_token', 'That link has expired or has already been used.')

  await audit({ actor: 'system', action: 'auth.email_verified', target: verified.userId, ip })
  if (verified.promoted) {
    await audit({ actor: 'system', action: 'platform.bootstrapped', target: verified.userId, ip })
  }
  return json({ ok: true })
}

export const POST = safe(postVerify)
