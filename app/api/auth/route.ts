import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import { cookieOptions, createSession, destroySession, getIdentity, getSession } from '@/lib/auth'
import { hashPassword, verifyPassword, timingSafeEqualStr } from '@/lib/crypto'
import { hasDb, one, q, tx } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, parseBody } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { authSchema } from '@/lib/validate'

export const dynamic = 'force-dynamic'

// A fixed, app-wide advisory lock serializes first-account creation across all app instances.
const BOOTSTRAP_LOCK = 73190421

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
    const bootstrapToken = process.env.BOOTSTRAP_TOKEN
    if (!bootstrapToken) return fail(503, 'bootstrap_unavailable', 'Private admin setup is not enabled. Contact the instance owner.')
    if (!timingSafeEqualStr(body.setupCode, bootstrapToken)) return fail(403, 'invalid_setup_code', 'The private setup code is incorrect.')

    const passwordHash = await hashPassword(body.password)
    const result = await tx(async (client) => {
      await client.query('select pg_advisory_xact_lock($1)', [BOOTSTRAP_LOCK])
      const countRows = await client.query('select count(*)::int as count from users')
      const userCount = Number((countRows.rows[0] as { count: number | string }).count)
      if (userCount > 0) return { locked: true as const }

      const slugRows = await client.query('select id from workspaces where slug = $1', [body.slug])
      if (slugRows.rows.length) return { slugTaken: true as const }

      const user = (await client.query(
        'insert into users (email, password_hash, name) values ($1,$2,$3) returning id',
        [body.email.toLowerCase(), passwordHash, body.name],
      )).rows[0] as { id: string }
      const workspace = (await client.query(
        'insert into workspaces (name, slug) values ($1,$2) returning id',
        [body.workspace, body.slug],
      )).rows[0] as { id: string }
      await client.query("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [workspace.id, user.id])
      return { locked: false as const, userId: user.id, workspaceId: workspace.id }
    })

    if ('locked' in result && result.locked) return fail(403, 'signup_closed', 'The private LEads admin account has already been created. Public registration is permanently closed.')
    if ('slugTaken' in result && result.slugTaken) return fail(409, 'slug_taken', 'That workspace address is taken. Try another.')

    const session = await createSession(result.userId, { ip, userAgent: req.headers.get('user-agent') ?? '' })
    const jar = await cookies()
    jar.set({ ...cookieOptions(session.expires), value: session.token })
    await audit({ workspaceId: result.workspaceId, actor: body.email, action: 'auth.signup', ip, detail: { bootstrapOwner: true } })
    return json({ ok: true, workspaceId: result.workspaceId, role: 'owner', redirectTo: '/workspace' }, { status: 201 })
  }

  if (body.action === 'login') {
    // Authentication is account-level. Workspace membership and platform role are
    // resolved independently after the password has been verified.
    const user = await one<{ id: string; password_hash: string; disabled_at: string | null }>(
      'select id,password_hash,disabled_at from users where lower(email)=$1 limit 1',
      [body.email.toLowerCase()],
    )
    const valid = user ? await verifyPassword(body.password, user.password_hash) : await verifyPassword(body.password, 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA')
    if (!user || !valid || user.disabled_at) {
      await audit({ actor: body.email, action: 'auth.login_failed', ip })
      return fail(401, 'bad_credentials', 'Email or password is wrong.')
    }

    const [platformRole, workspace] = await Promise.all([
      one<{ role: 'super_admin' | 'support' }>('select role from platform_admins where user_id=$1', [user.id]),
      one<{ id: string }>(
        "select w.id from memberships m join workspaces w on w.id=m.workspace_id where m.user_id=$1 and w.status='active' order by m.created_at asc limit 1",
        [user.id],
      ),
    ])
    if (!platformRole && !workspace) return fail(403, 'account_without_access', 'This account has no active platform or workspace access.')

    const session = await createSession(user.id, { ip, userAgent: req.headers.get('user-agent') ?? '' })
    const jar = await cookies()
    jar.set({ ...cookieOptions(session.expires), value: session.token })
    await q('update users set last_login_at=now() where id=$1', [user.id])
    await audit({ actor: body.email, action: 'auth.login', ip, detail: { platformRole: platformRole?.role ?? null } })
    return json({ ok: true, redirectTo: platformRole ? '/platform' : '/workspace', platformRole: platformRole?.role ?? null })
  }

  const identity = await getIdentity()
  if (identity) {
    await destroySession(identity.sessionId)
    await audit({ actor: identity.email, action: 'auth.logout', ip })
  }
  const jar = await cookies()
  jar.delete('leads_session')
  return json({ ok: true })
}

export async function GET() {
  const identity = await getIdentity()
  if (!identity) return fail(401, 'unauthorised', 'Sign in.')
  const [workspace, platform] = await Promise.all([
    getSession(),
    one<{ role: 'super_admin' | 'support' }>('select role from platform_admins where user_id=$1', [identity.userId]),
  ])
  if (!workspace && !platform) return fail(401, 'unauthorised', 'No active access.')
  return json({
    user: { email: identity.email, name: identity.name, role: workspace?.role ?? null },
    workspace: workspace ? { id: workspace.workspaceId, name: workspace.workspaceName } : null,
    platform: platform ? { role: platform.role } : null,
  })
}
