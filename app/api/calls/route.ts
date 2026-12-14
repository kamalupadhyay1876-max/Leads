import { getSession } from '@/lib/auth'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { placeCall } from '@/lib/calling'
import { getEntitlement, upgradeHint } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const items = await q(
    `select c.id, c.provider, c.to_number, c.status, c.outcome, c.duration_s, c.last_error, c.created_at,
            l.name as lead_name
       from calls c left join leads l on l.id = c.lead_id
      where c.workspace_id = $1 order by c.created_at desc limit 50`,
    [session.workspaceId],
  )
  return json({ items })
}

/** Place one call by hand, or from a workflow. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can place calls.')
  if (!hasDb()) return notConfigured()
  // paid gate, enforced here and not in the UI: hiding a button is a suggestion
  const entitlement = await getEntitlement(session.workspaceId)
  if (!entitlement.features.calling) {
    return fail(402, 'payment_required', `calling needs an active plan. ${upgradeHint}`)
  }

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { leadId?: string; to?: string; script?: string }
  const lead = body.leadId
    ? await q<{ id: string; phone: string | null; name: string | null }>(`select id, phone, name from leads where id = $1 and workspace_id = $2`, [body.leadId, session.workspaceId])
    : []
  const to = body.to ?? lead[0]?.phone ?? ''
  if (!to) return fail(422, 'no_number', 'That lead has no phone number.')

  const script = body.script ?? `Namaste ${lead[0]?.name ?? ''}, this is a call from the team about your enquiry. Is now a good time?`
  const result = await placeCall({ workspaceId: session.workspaceId, leadId: lead[0]?.id ?? null, to, script })
  return result.ok ? json({ ok: true, provider: result.provider }, { status: 201 }) : fail(502, 'call_failed', result.error ?? 'The provider refused the call.')
}
