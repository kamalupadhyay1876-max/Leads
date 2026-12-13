import { getPlatformAdmin } from '@/lib/platform-admin'
import { q } from '@/lib/db'
import { fail, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const admin = await getPlatformAdmin().catch(() => null)
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const events = await q(
    `select p.id,p.action,p.target_type,p.target_id,p.detail,p.created_at,u.email as actor_email
       from platform_audit_log p
       left join users u on u.id=p.actor_user_id
      order by p.created_at desc
      limit 100`,
  )
  return json({ events })
}
