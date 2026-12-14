import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const items = await q<{ id: string; name: string; slug: string; role: string; plan: string; suspended_at: string | null }>(
    `select w.id, w.name, w.slug, m.role, w.plan, w.suspended_at
       from memberships m join workspaces w on w.id = m.workspace_id
      where m.user_id = $1 order by w.name`,
    [session.userId],
  )
  return json({ items, active: session.workspaceId })
}

/** Switch the session to another workspace the user actually belongs to. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { workspaceId?: string }
  if (!body.workspaceId) return fail(422, 'missing_workspace', 'Which workspace?')

  // membership is the authorisation, not the request body
  const member = await one<{ role: string }>(
    `select role from memberships where user_id = $1 and workspace_id = $2`,
    [session.userId, body.workspaceId],
  )
  if (!member) return fail(403, 'not_a_member', 'You are not a member of that workspace.')

  const workspace = await one<{ suspended_at: string | null }>(`select suspended_at from workspaces where id = $1`, [body.workspaceId])
  if (workspace?.suspended_at) return fail(403, 'suspended', 'That workspace is suspended. Contact support.')

  await q(`update sessions set workspace_id = $1 where id = $2`, [body.workspaceId, session.sessionId])
  await audit({ workspaceId: body.workspaceId, actor: session.email, action: 'workspace.switched', ip: clientIp(req) })
  return json({ ok: true, workspaceId: body.workspaceId, role: member.role })
}
