import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { validateGraph } from '@/lib/orchestrator'
import { getEntitlement, upgradeHint } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const items = await q(
    `select w.id, w.name, w.graph, w.enabled, w.updated_at,
            (select count(*) from workflow_runs r where r.workflow_id = w.id)::text as runs,
            (select max(started_at) from workflow_runs r where r.workflow_id = w.id) as last_run
       from workflows w where w.workspace_id = $1 order by w.updated_at desc`,
    [session.workspaceId],
  )
  const entitlement = await getEntitlement(session.workspaceId)
  return json({ items, entitlement: { status: entitlement.status, features: entitlement.features, headline: entitlement.headline } })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can build automations.')
  if (!hasDb()) return notConfigured()
  // paid gate, enforced here and not in the UI: hiding a button is a suggestion
  const entitlement = await getEntitlement(session.workspaceId)
  if (!entitlement.features.automations) {
    return fail(402, 'payment_required', `automations needs an active plan. ${upgradeHint}`)
  }

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { name?: string; graph?: unknown; enabled?: boolean }
  const name = (body.name ?? '').trim()
  if (name.length < 2) return fail(422, 'bad_name', 'Give the automation a name.')
  const valid = validateGraph(body.graph)
  if (!valid.ok) return fail(422, 'bad_graph', valid.error ?? 'That workflow is not valid.')

  const currentCount = await q<{ count: string }>(`select count(*)::text as count from workflows where workspace_id = $1`, [session.workspaceId])
  const workflowLimit = entitlement.status === 'trial' ? 1 : Number.POSITIVE_INFINITY
  if (Number(currentCount[0]?.count ?? 0) >= workflowLimit) return fail(409, 'plan_limit', 'Trial includes 1 automation. Upgrade for more.')

  const created = await q<{ id: string }>(
    `insert into workflows (workspace_id, name, graph, enabled, created_by) values ($1,$2,$3,$4,$5) returning id`,
    [session.workspaceId, name.slice(0, 80), JSON.stringify(body.graph), body.enabled !== false, session.userId],
  )
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'workflow.created', target: created[0]?.id ?? null, ip: clientIp(req) })
  return json({ ok: true, id: created[0]?.id }, { status: 201 })
}

export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can change automations.')
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { id?: string; enabled?: boolean; name?: string; graph?: unknown }
  if (!body.id) return fail(422, 'missing_id', 'Which automation?')
  if (body.graph !== undefined) {
    const valid = validateGraph(body.graph)
    if (!valid.ok) return fail(422, 'bad_graph', valid.error ?? 'That workflow is not valid.')
  }

  const rows = await q(
    `update workflows set
        enabled = coalesce($1, enabled),
        name = coalesce($2, name),
        graph = coalesce($3::jsonb, graph),
        updated_at = now()
      where id = $4 and workspace_id = $5 returning id`,
    [body.enabled ?? null, body.name?.slice(0, 80) ?? null, body.graph ? JSON.stringify(body.graph) : null, body.id, session.workspaceId],
  )
  if (rows.length === 0) return fail(404, 'not_found', 'No such automation.')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'workflow.updated', target: body.id, ip: clientIp(req) })
  return json({ ok: true })
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can delete automations.')
  if (!hasDb()) return notConfigured()

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return fail(422, 'missing_id', 'Which automation?')
  const rows = await q(`delete from workflows where id = $1 and workspace_id = $2 returning id`, [id, session.workspaceId])
  if (rows.length === 0) return fail(404, 'not_found', 'No such automation.')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'workflow.deleted', target: id, ip: clientIp(req) })
  return json({ ok: true })
}
