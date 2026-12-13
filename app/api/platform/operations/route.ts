import { getPlatformAdmin } from '@/lib/platform-admin'
import { q, one, tx } from '@/lib/db'
import { fail, guard, json } from '@/lib/http'
import { z } from 'zod'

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


export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const parsed = z.object({ eventId: z.string().uuid(), reason: z.string().trim().min(5).max(500) }).safeParse(await req.json().catch(() => null))
  if (!parsed.success) return fail(422, 'invalid_retry', 'Choose a failed event and provide a retry reason.')
  const { eventId, reason } = parsed.data
  const event = await tx(async client => {
    const result = await client.query(
      "update automation_events set processing_status='queued',next_attempt_at=now(),locked_at=null,last_error=null where id=$1 and processing_status='failed' returning id,workspace_id",
      [eventId],
    )
    const row = result.rows[0] as { id: string; workspace_id: string } | undefined
    if (!row) return null
    await client.query(
      "insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,'automation.event_requeued','automation_event',$2,$3)",
      [admin.userId, eventId, JSON.stringify({ workspaceId: row.workspace_id, reason })],
    )
    return row
  })
  if (!event) return fail(409, 'event_not_retryable', 'This event is no longer failed or does not exist.')
  return json({ ok: true, eventId })
}
