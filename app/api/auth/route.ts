import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import { cookieOptions, createSession, destroySession, getSession } from '@/lib/auth'
import { hashPassword, verifyPassword } from '@/lib/crypto'
import { hasDb, one, q, tx } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, parseBody } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { authSchema } from '@/lib/validate'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked

  const ip = clientIp(req)
  const gate = await limit(`auth:${ip}`, 10, 10 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many attempts. Wait a few minutes.')

  const parsed = await parseBody(req, authSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data
  if (body.action !== 'logout' && !hasDb()) return notConfigured()

  if (body.action === 'signup') {
    const existing = await one(`select id from users where lower(email) = $1`, [body.email])
    if (existing) return fail(409, 'email_taken', 'That email already has an account. Sign in instead.')

    const taken = await one(`select id from workspaces where slug = $1`, [body.slug])
    if (taken) return fail(409, 'slug_taken', 'That workspace address is taken. Try another.')

    const passwordHash = await hashPassword(body.password)
    const created = await tx(async (client) => {
      const user = (await client.query(`insert into users (email, password_hash, name) values ($1,$2,$3) returning id`, [body.email, passwordHash, body.name])).rows[0] as { id: string }
      const workspace = (await client.query(`insert into workspaces (name, slug) values ($1,$2) returning id`, [body.workspace, body.slug])).rows[0] as { id: string }
      await client.query(`insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')`, [workspace.id, user.id])
      return { userId: user.id, workspaceId: workspace.id }
    })

    const session = await createSession(created.userId, { ip, userAgent: req.headers.get('user-agent') ?? '' })
    const jar = await cookies()
    jar.set({ ...cookieOptions(session.expires), value: session.token })

    await audit({ workspaceId: created.workspaceId, actor: body.email, action: 'auth.signup', ip })
    return json({ ok: true, workspaceId: created.workspaceId }, { status: 201 })
  }

  if (body.action === 'login') {
    const user = await one<{ id: string; password_hash: string; disabled_at: string | null }>(
      `select id, password_hash, disabled_at from users where lower(email) = $1`,
      [body.email],
    )
    // same message and roughly the same work whether the email exists or not
    const valid = user ? await verifyPassword(body.password, user.password_hash) : await verifyPassword(body.password, 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA')
    if (!user || !valid || user.disabled_at) {
      await audit({ actor: body.email, action: 'auth.login_failed', ip })
      return fail(401, 'bad_credentials', 'Email or password is wrong.')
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

export async function GET() {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  return json({
    user: { email: session.email, name: session.name, role: session.role },
    workspace: { id: session.workspaceId, name: session.workspaceName },
  })
}
