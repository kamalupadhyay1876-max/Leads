import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hashToken, newToken } from '@/lib/crypto'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, parseBody } from '@/lib/http'
import { inviteSchema, teamRoleSchema } from '@/lib/validate'
import { isVerified, verifyFirstMessage } from '@/lib/verified'
import { planFor } from '@/lib/plans'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()
  const members = await q(
    `select u.id, u.name, u.email, m.role, m.created_at, u.last_login_at
       from memberships m join users u on u.id = m.user_id
      where m.workspace_id = $1 order by m.created_at asc`,
    [session.workspaceId],
  )
  const invites = await q(
    `select id, email, role, created_at, expires_at from invites
      where workspace_id = $1 and accepted_at is null and expires_at > now() order by created_at desc`,
    [session.workspaceId],
  )
  return json({ members, invites, you: session.userId, canManage: session.role !== 'member' })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can invite people.')
  if (!hasDb()) return notConfigured()

  const parsed = await parseBody(req, inviteSchema)
  if (!parsed.ok) return parsed.response

  const existing = await one(`select u.id from users u join memberships m on m.user_id = u.id where lower(u.email) = $1 and m.workspace_id = $2`, [parsed.data.email, session.workspaceId])
  if (existing) return fail(409, 'already_member', 'That person is already in this workspace.')

  const token = newToken()
  const invite = await one<{ id: string }>(
    `insert into invites (workspace_id, email, role, token_hash, invited_by, expires_at)
     values ($1,$2,$3,$4,$5, now() + interval '7 days')
     on conflict (workspace_id, lower(email)) where accepted_at is null
     do update set token_hash = excluded.token_hash, role = excluded.role, expires_at = excluded.expires_at
     returning id`,
    [session.workspaceId, parsed.data.email, parsed.data.role, hashToken(token), session.userId],
  )
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'apikey.created', target: invite?.id ?? null, ip: clientIp(req), detail: { invite: parsed.data.email, role: parsed.data.role } })

  // No mail provider in this build, so the link is returned once for the owner to send.
  return json({ id: invite?.id, link: `/join/${token}`, note: 'Send this link yourself. It works once and expires in seven days.' }, { status: 201 })
}

export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role !== 'owner') return fail(403, 'forbidden', 'Only the owner can change roles.')
  if (!hasDb()) return notConfigured()

  const parsed = await parseBody(req, teamRoleSchema)
  if (!parsed.ok) return parsed.response
  if (parsed.data.userId === session.userId) return fail(409, 'self_change', 'You cannot change your own role.')

  const row = await one(
    `update memberships set role = $1 where workspace_id = $2 and user_id = $3 returning user_id`,
    [parsed.data.role, session.workspaceId, parsed.data.userId],
  )
  if (!row) return fail(404, 'not_found', 'That person is not in this workspace.')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'connector.created', target: parsed.data.userId, ip: clientIp(req), detail: { role: parsed.data.role } })
  return json({ ok: true })
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role !== 'owner') return fail(403, 'forbidden', 'Only the owner can remove someone.')
  if (!hasDb()) return notConfigured()

  const url = new URL(req.url)
  const userId = url.searchParams.get('userId')
  const inviteId = url.searchParams.get('inviteId')
  if (inviteId) {
    await q(`delete from invites where id = $1 and workspace_id = $2`, [inviteId, session.workspaceId])
    return json({ ok: true })
  }
  if (!userId) return fail(422, 'missing', 'Which person?')
  if (userId === session.userId) return fail(409, 'self_remove', 'You cannot remove yourself.')
  const row = await one(`delete from memberships where workspace_id = $1 and user_id = $2 returning user_id`, [session.workspaceId, userId])
  if (!row) return fail(404, 'not_found', 'That person is not in this workspace.')
  await q(`delete from sessions where user_id = $1`, [userId])
  return json({ ok: true })
}
