import { getPlatformAdmin } from '@/lib/platform-admin'
import { q, one } from '@/lib/db'
import { fail, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const [queue, summary, failures] = await Promise.all([
    q(
      `select processing_status,count(*)::int as count,
              min(created_at) as oldest_created_at,
              max(processed_at) as last_processed_at
         from automation_events
        group by processing_status
        order by processing_status`,
    ),
    one(
      `select
         count(*) filter (where processing_status in ('received','queued'))::int as pending,
         count(*) filter (where processing_status='failed')::int as failed,
         count(*) filter (where processing_status='processed' and processed_at>now()-interval '24 hours')::int as processed_24h,
         min(created_at) filter (where processing_status in ('received','queued')) as oldest_pending_at,
         max(processed_at) as last_processed_at
       from automation_events`,
    ),
    q(
      `select e.id,e.workspace_id,w.name as workspace_name,e.channel,e.event_type,e.attempt_count,e.last_error,e.created_at
         from automation_events e
         left join workspaces w on w.id=e.workspace_id
        where e.processing_status='failed'
        order by e.created_at desc
        limit 25`,
    ),
  ])
  return json({ queue, summary, failures })
}
