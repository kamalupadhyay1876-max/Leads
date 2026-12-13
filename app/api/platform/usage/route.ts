import { getPlatformAdmin } from '@/lib/platform-admin'
import { q } from '@/lib/db'
import { fail, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const workspaces = await q(
    `select w.id,w.name,w.slug,w.status,
            coalesce(s.plan_code,w.plan,'free') as plan,
            coalesce(s.status,'active') as subscription_status,
            (select count(*)::int from leads l where l.workspace_id=w.id) as leads,
            (select count(*)::int from memberships m where m.workspace_id=w.id) as users,
            (select count(*)::int from automation_conversations c where c.workspace_id=w.id) as conversations,
            (select count(*)::int from automation_events e where e.workspace_id=w.id) as automation_events
       from workspaces w
       left join subscriptions s on s.workspace_id=w.id
      order by w.created_at desc
      limit 200`,
  )
  return json({ workspaces })
}
