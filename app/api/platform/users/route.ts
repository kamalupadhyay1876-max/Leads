import { getPlatformAdmin } from '@/lib/platform-admin'
import { one, q, tx } from '@/lib/db'
import { fail, guard, json } from '@/lib/http'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const updateSchema = z.object({
  userId: z.string().uuid(),
  action: z.enum(['disable', 'enable', 'platform_role']),
  role: z.enum(['super_admin', 'support', 'none']).optional(),
  reason: z.string().trim().min(5).max(500),
})

export async function GET(req: Request) {
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const search = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 80).toLowerCase()
  const users = await q(
    `select u.id,u.name,u.email,u.created_at,u.last_login_at,u.disabled_at,
            pa.role as platform_role,
            coalesce(json_agg(json_build_object('workspaceId',w.id,'workspaceName',w.name,'role',m.role))
              filter (where w.id is not null),'[]'::json) as workspaces
       from users u
       left join memberships m on m.user_id=u.id
       left join workspaces w on w.id=m.workspace_id
       left join platform_admins pa on pa.user_id=u.id
      where ($1='' or lower(u.email) like '%'||$1||'%' or lower(u.name) like '%'||$1||'%')
      group by u.id,pa.role
      order by u.created_at desc
      limit 200`,
    [search],
  )
  return json({ users: users.map((user: Record<string, unknown>) => ({ ...user, isCurrent: user.id === admin.userId })) })
}

export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const raw = await req.json().catch(() => null)
  const parsed = updateSchema.safeParse(raw)
  if (!parsed.success) return fail(422, 'invalid_user_action', 'Choose a user, action and reason (at least 5 characters).')
  const { userId, action, role, reason } = parsed.data
  if (userId === admin.userId && (action === 'disable' || (action === 'platform_role' && role !== 'super_admin'))) {
    return fail(409, 'self_lockout', 'You cannot disable or demote your own Super Admin account.')
  }

  const target = await one<{ id: string; disabled_at: string | null; platform_role: string | null }>(
    'select u.id,u.disabled_at,pa.role as platform_role from users u left join platform_admins pa on pa.user_id=u.id where u.id=$1',
    [userId],
  )
  if (!target) return fail(404, 'user_not_found', 'User not found.')

  if (action === 'platform_role') {
    if (!role) return fail(422, 'role_required', 'Choose a platform role.')
    if (target.platform_role === 'super_admin' && role !== 'super_admin') {
      const count = await one<{ count: number | string }>("select count(*)::int as count from platform_admins pa join users u on u.id=pa.user_id where pa.role='super_admin' and u.disabled_at is null")
      if (Number(count?.count ?? 0) <= 1) return fail(409, 'last_super_admin', 'The last active Super Admin cannot be demoted or removed.')
    }
    await tx(async client => {
      if (role === 'none') {
        await client.query('delete from platform_admins where user_id=$1', [userId])
      } else {
        await client.query(
          'insert into platform_admins(user_id,role,created_by) values($1,$2,$3) on conflict(user_id) do update set role=excluded.role',
          [userId, role, admin.userId],
        )
      }
      await client.query(
        'insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,$2,\'user\',$3,$4)',
        [admin.userId, role === 'none' ? 'platform.role_removed' : 'platform.role_changed', userId, JSON.stringify({ role, reason })],
      )
    })
    return json({ ok: true })
  }

  if (action === 'disable') {
    const owned = await q<{ workspace_id: string; workspace_name: string; active_owners: number }>(
      `select w.id as workspace_id,w.name as workspace_name,
              count(m2.user_id) filter (where u2.disabled_at is null)::int as active_owners
         from memberships m
         join workspaces w on w.id=m.workspace_id
         left join memberships m2 on m2.workspace_id=w.id and m2.role='owner'
         left join users u2 on u2.id=m2.user_id
        where m.user_id=$1 and m.role='owner' and w.status='active'
        group by w.id,w.name
       having count(m2.user_id) filter (where u2.disabled_at is null) <= 1`,
      [userId],
    )
    if (owned.length) return fail(409, 'last_workspace_owner', 'This user is the only active owner of: ' + owned.map(row => row.workspace_name).join(', ') + '. Transfer workspace ownership before disabling this account.')
  }

  if (action === 'disable' && target.platform_role === 'super_admin') {
    const count = await one<{ count: number | string }>("select count(*)::int as count from platform_admins pa join users u on u.id=pa.user_id where pa.role='super_admin' and u.disabled_at is null")
    if (Number(count?.count ?? 0) <= 1) return fail(409, 'last_super_admin', 'The last active Super Admin cannot be disabled.')
  }

  await tx(async client => {
    await client.query('update users set disabled_at=$2 where id=$1', [userId, action === 'disable' ? new Date() : null])
    if (action === 'disable') await client.query('delete from sessions where user_id=$1', [userId])
    await client.query(
      'insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,$2,\'user\',$3,$4)',
      [admin.userId, action === 'disable' ? 'platform.user_disabled' : 'platform.user_enabled', userId, JSON.stringify({ reason, sessionsRevoked: action === 'disable' })],
    )
  })
  return json({ ok: true })
}
