import { hasDb, one, q } from '@/lib/db'
import { json, notConfigured } from '@/lib/http'
import { requirePlatformAdmin } from '@/lib/platform'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { response } = await requirePlatformAdmin()
  if (response) return response
  if (!hasDb()) return notConfigured()

  // counts, not customer records: the platform admin sees health, not somebody else's leads
  const totals = await one<{
    businesses: string; users: string; suspended: string; verified: string; leads: string; pending_payments: string
  }>(`select
        (select count(*) from workspaces)::text as businesses,
        (select count(*) from users)::text as users,
        (select count(*) from workspaces where suspended_at is not null)::text as suspended,
        (select count(*) from users where email_verified_at is not null)::text as verified,
        (select count(*) from leads)::text as leads,
        (select count(*) from payments where status = 'submitted')::text as pending_payments`)

  const businesses = await q<{ id: string; name: string; slug: string; plan: string; created_at: string; suspended_at: string | null; owner_email: string | null; seats: string; leads: string }>(
    `select w.id, w.name, w.slug, w.plan, w.created_at, w.suspended_at,
            (select u.email from memberships m join users u on u.id = m.user_id where m.workspace_id = w.id and m.role = 'owner' order by m.created_at limit 1) as owner_email,
            (select count(*) from memberships m where m.workspace_id = w.id)::text as seats,
            (select count(*) from leads l where l.workspace_id = w.id)::text as leads
       from workspaces w order by w.created_at desc limit 50`)

  const integrations = await q<{ kind: string; n: string }>(
    `select kind, count(*)::text as n from connectors where status = 'connected' group by kind order by n desc`)

  return json({ totals, businesses, integrations })
}
