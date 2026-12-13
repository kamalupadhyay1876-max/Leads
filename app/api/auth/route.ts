import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import { cookieOptions, createSession, destroySession, getIdentity, getSession } from '@/lib/auth'
import { verifyPassword } from '@/lib/crypto'
import { hasDb, one, q } from '@/lib/db'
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
    return fail(410, 'legacy_setup_disabled', 'Use /setup/platform for the one-time platform owner account, or /signup to create a customer business workspace.')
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
    if (platformRole?.role === 'support' && !workspace) return fail(403, 'support_console_unavailable', 'This support account has no customer workspace and the support console is not enabled yet.')

    const session = await createSession(user.id, { ip, userAgent: req.headers.get('user-agent') ?? '' })
    const jar = await cookies()
    jar.set({ ...cookieOptions(session.expires), value: session.token })
    await q('update users set last_login_at=now() where id=$1', [user.id])
    await audit({ actor: body.email, action: 'auth.login', ip, detail: { platformRole: platformRole?.role ?? null } })
    return json({ ok: true, redirectTo: platformRole?.role === 'super_admin' ? '/platform' : '/workspace', platformRole: platformRole?.role ?? null })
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
