import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import { cookieOptions, createSession } from '@/lib/auth'
import { hashPassword, hashToken, newToken } from '@/lib/crypto'
import { hasDb, one, q, tx } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, parseBody } from '@/lib/http'
import { canSend, sendMail } from '@/lib/mailer'
import { limit } from '@/lib/ratelimit'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const requestSchema = z.object({ action: z.literal('request'), email: z.string().trim().toLowerCase().email().max(160) })
const completeSchema = z.object({ action: z.literal('complete'), token: z.string().trim().min(20).max(200), password: z.string().min(10, 'At least 10 characters').max(200) })
const schema = z.discriminatedUnion('action', [requestSchema, completeSchema])

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked

  const ip = clientIp(req)
  const gate = await limit(`reset:${ip}`, 5, 15 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many attempts. Try again in a few minutes.')

  const parsed = await parseBody(req, schema)
  if (!parsed.ok) return parsed.response
  if (!hasDb()) return notConfigured()

  if (parsed.data.action === 'request') {
    const user = await one<{ id: string; email: string }>(`select id, email from users where lower(email) = $1 and disabled_at is null`, [parsed.data.email])

    // Always the same answer, so this endpoint cannot be used to discover who has an account.
    const generic = { ok: true, note: 'If that address has an account, a reset link is on its way.' }
    if (!user) return json(generic)

    // Never mint or expose a reset token unless a delivery channel is configured.
    // Returning the link here would let any unauthenticated caller take over an account.
    if (!canSend()) {
      await audit({ actor: user.email, action: 'auth.reset_delivery_unavailable', ip })
      return json(generic)
    }

    const token = newToken()
    const tokenHash = hashToken(token)
    await q(
      `insert into password_resets (user_id, token_hash, expires_at, ip) values ($1,$2, now() + interval '30 minutes', $3)`,
      [user.id, tokenHash, ip.slice(0, 60)],
    )
    const base = process.env.APP_URL ?? new URL(req.url).origin
    const link = `${base}/reset?token=${token}`
    const sent = await sendMail({
      to: user.email,
      subject: 'Reset your LEads password',
      text: `Someone asked to reset the password for this address.\n\n${link}\n\nThe link works once and expires in 30 minutes. If this was not you, ignore this email — nothing changes.`,
    })
    if (!sent.ok) {
      await q(`update password_resets set used_at = now() where token_hash = $1 and used_at is null`, [tokenHash])
    }
    await audit({
      actor: user.email,
      action: sent.ok ? 'auth.reset_requested' : 'auth.reset_delivery_failed',
      ip,
      detail: { delivered: sent.ok, via: sent.via },
    })
    return json(generic)
  }

  const resetToken = parsed.data.token
  const passwordHash = await hashPassword(parsed.data.password)
  // Consume the one-time token, update the password and revoke old sessions atomically.
  // Concurrent requests cannot both win the same unused reset token.
  const reset = await tx(async (client) => {
    const consumed = (await client.query(
      `update password_resets set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning id, user_id`,
      [hashToken(resetToken)],
    )).rows[0] as { id: string; user_id: string } | undefined
    if (!consumed) return null
    await client.query(`update users set password_hash = $1 where id = $2`, [passwordHash, consumed.user_id])
    await client.query(`delete from sessions where user_id = $1`, [consumed.user_id])
    return consumed
  })
  if (!reset) return fail(400, 'bad_token', 'That link has expired or was already used. Ask for a new one.')

  const user = await one<{ id: string; email: string }>(`select id, email from users where id = $1`, [reset.user_id])
  const session = await createSession(reset.user_id, { ip, userAgent: req.headers.get('user-agent') ?? '' })
  const jar = await cookies()
  jar.set({ ...cookieOptions(session.expires), value: session.token })

  await audit({ actor: user?.email ?? 'unknown', action: 'auth.login', ip, detail: { passwordReset: true } })
  return json({ ok: true, note: 'Password changed. Every other session was signed out.' })
}
