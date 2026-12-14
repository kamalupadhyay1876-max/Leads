import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import { cookieOptions, createSession, destroySession, getSession } from '@/lib/auth'
import { hashPassword, hashToken, newToken, verifyPassword, open, seal } from '@/lib/crypto'
import { hasDb, one, q, tx } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, parseBody, safe } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { authSchema } from '@/lib/validate'
import { registrationLocked } from '@/lib/settings'
import { canSend, sendMail } from '@/lib/mailer'
import { verifyTotp } from '@/lib/totp'
import { verifyEmail } from '@/lib/email-templates'

export const dynamic = 'force-dynamic'

async function postAuth(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked

  const ip = clientIp(req)
  const ipGate = await limit(`auth-ip:${ip}`, 60, 10 * 60 * 1000)
  if (!ipGate.ok) return fail(429, 'rate_limited', 'Too many attempts from this network. Wait a few minutes.')

  const parsed = await parseBody(req, authSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data
  if (body.action === 'login') {
    const accountGate = await limit(`auth-account:${hashToken(body.email)}`, 10, 10 * 60 * 1000)
    if (!accountGate.ok) return fail(429, 'rate_limited', 'Too many attempts for this account. Wait a few minutes.')
  }
  if (body.action !== 'logout' && !hasDb()) return notConfigured()

  if (body.action === 'signup') {
    // open by default: every business that signs up gets its own isolated workspace.
    // the lock is still honoured if a deployment deliberately turns it on.
    const locked = await registrationLocked().catch(() => false)
    if (locked) return fail(403, 'registration_locked', 'This deployment is private. Ask the owner for an invite.')

    const existing = await one(`select id from users where lower(email) = $1`, [body.email])
    if (existing) return fail(409, 'email_taken', 'That email already has an account. Sign in instead.')

    const taken = await one(`select id from workspaces where slug = $1`, [body.slug])
    if (taken) return fail(409, 'slug_taken', 'That workspace address is taken. Try another.')

    // Verification is an identity boundary. Never create an account or return a token if
    // there is no delivery channel capable of proving mailbox ownership.
    if (!canSend()) {
      return fail(503, 'email_unavailable', 'Email delivery is not configured on this server. Contact the owner.')
    }

    const passwordHash = await hashPassword(body.password)
    const verifyToken = newToken()
    const verifyTokenHash = hashToken(verifyToken)
    const created = await tx(async (client) => {
      const user = (await client.query(
        `insert into users (email, password_hash, name) values ($1,$2,$3) returning id`,
        [body.email, passwordHash, body.name],
      )).rows[0] as { id: string }
      const workspace = (await client.query(
        `insert into workspaces (name, slug) values ($1,$2) returning id`,
        [body.workspace, body.slug],
      )).rows[0] as { id: string }
      await client.query(
        `insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')`,
        [workspace.id, user.id],
      )
      await client.query(
        `insert into email_verifications (user_id, token_hash, expires_at) values ($1,$2, now() + interval '24 hours')`,
        [user.id, verifyTokenHash],
      )
      return { userId: user.id, workspaceId: workspace.id }
    })

    const base = (process.env.APP_URL ?? new URL(req.url).origin).replace(/\/+$/, '')
    const verifyUrl = `${base}/verify?token=${verifyToken}`
    const mail = verifyEmail(body.name, verifyUrl)
    const sent = await sendMail({ to: body.email, ...mail }).catch(() => ({ ok: false, via: 'none', error: 'send failed' }))
    if (!sent.ok) {
      // Do not leave an unverified account that can never complete onboarding.
      await tx(async (client) => {
        await client.query(`delete from workspaces where id = $1`, [created.workspaceId])
        await client.query(`delete from users where id = $1`, [created.userId])
      })
      return fail(503, 'email_delivery_failed', 'We could not deliver the verification email. No account was created. Please try again later.')
    }

    const session = await createSession(created.userId, { ip, userAgent: req.headers.get('user-agent') ?? '' })
    const jar = await cookies()
    jar.set({ ...cookieOptions(session.expires), value: session.token })

    await audit({ workspaceId: created.workspaceId, actor: body.email, action: 'auth.signup', ip })
    return json({ ok: true, workspaceId: created.workspaceId, emailed: true }, { status: 201 })
  }

  if (body.action === 'login') {
    const user = await one<{ id: string; password_hash: string; disabled_at: string | null; email_verified_at: string | null; totp_secret: string | null; totp_enabled_at: string | null }>(
      `select id, password_hash, disabled_at, email_verified_at, totp_secret, totp_enabled_at from users where lower(email) = $1`,
      [body.email],
    )
    // same message and roughly the same work whether the email exists or not
    const valid = user ? await verifyPassword(body.password, user.password_hash) : await verifyPassword(body.password, 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA')
    if (!user || !valid || user.disabled_at) {
      await audit({ actor: body.email, action: 'auth.login_failed', ip })
      return fail(401, 'bad_credentials', 'Email or password is wrong.')
    }

    if (!user.email_verified_at) return fail(403, 'email_not_verified', 'Verify your email address before signing in.')

    // second factor, after the password is known good and before any session exists
    if (user.totp_enabled_at) {
      const code = (body as { code?: string }).code ?? ''
      const recovery = (body as { recoveryCode?: string }).recoveryCode ?? ''

      let storedSecret = user.totp_secret ?? ''
      let secret = storedSecret
      try {
        if (storedSecret.startsWith('v1.')) {
          secret = open(storedSecret, `totp|${user.id}`)
        } else if (storedSecret) {
          // Lazy migration for TOTP secrets created before user-bound encryption.
          await q(`update users set totp_secret = $1 where id = $2 and totp_secret = $3`, [seal(storedSecret, `totp|${user.id}`), user.id, storedSecret])
        }
      } catch {
        return fail(503, 'mfa_secret_unavailable', 'Authenticator secret could not be safely read. Contact the administrator.')
      }
      let passed = verifyTotp(secret, code)
      if (!passed && recovery) {
        // a lost phone: one-time codes, hashed at rest, marked used on success
        const row = await one<{ id: string }>(
          `update recovery_codes set used_at = now()
            where user_id = $1 and code_hash = $2 and used_at is null
            returning id`,
          [user.id, hashToken(recovery.trim().toUpperCase())],
        )
        if (row) passed = true
      }

      if (!passed) {
        await audit({ actor: body.email, action: 'mfa.failed', ip })
        // the caller is told what is missing, not whether the code was close
        return fail(401, 'mfa_required', code || recovery ? 'That code did not work.' : 'Enter the code from your authenticator app.')
      }
    }

    const allowed = await one<{ n: string }>(
      `select count(*)::text as n from memberships m join workspaces w on w.id = m.workspace_id
        where m.user_id = $1 and w.suspended_at is null`, [user.id])
    if (Number(allowed?.n ?? 0) === 0) {
      await audit({ actor: body.email, action: 'auth.login_failed', ip })
      return fail(403, 'suspended', 'This workspace is suspended. Contact support.')
    }

    const session = await createSession(user.id, { ip, userAgent: req.headers.get('user-agent') ?? '' })
    const jar = await cookies()
    jar.set({ ...cookieOptions(session.expires), value: session.token })
    await q(`update users set last_login_at = now() where id = $1`, [user.id])
    await audit({ actor: body.email, action: 'auth.login', ip })
    return json({ ok: true })
  }

  const session = await getSession()
  if (session) {
    await destroySession(session.sessionId)
    await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'auth.logout', ip })
  }
  const jar = await cookies()
  jar.delete('leads_session')
  return json({ ok: true })
}

async function getAuth() {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  return json({
    user: { email: session.email, name: session.name, role: session.role },
    workspace: { id: session.workspaceId, name: session.workspaceName },
  })
}

export const POST = safe(postAuth)
export const GET = safe(getAuth)
