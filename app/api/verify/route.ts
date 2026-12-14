import { audit } from '@/lib/audit'
import { hashToken } from '@/lib/crypto'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured } from '@/lib/http'

export const dynamic = 'force-dynamic'

/** Single use, 24 hours. A token is hashed at rest, so a database leak does not hand out accounts. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  // input is validated before infrastructure: a missing token is the caller's mistake, not a
  // configuration detail they should be able to probe
  const token = new URL(req.url).searchParams.get('token')
  if (!token) return fail(422, 'missing_token', 'That link is incomplete.')
  if (!hasDb()) return notConfigured()

  const row = await one<{ id: string; user_id: string }>(
    `select id, user_id from email_verifications
      where token_hash = $1 and used_at is null and expires_at > now()`,
    [hashToken(token)],
  )
  if (!row) return fail(400, 'bad_token', 'That link has expired or has already been used.')

  await q(`update email_verifications set used_at = now() where id = $1`, [row.id])
  await q(`update users set email_verified_at = now() where id = $1`, [row.user_id])
  await audit({ actor: 'system', action: 'auth.email_verified', target: row.user_id, ip: clientIp(req) })
  return json({ ok: true })
}
