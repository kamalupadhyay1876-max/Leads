import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { one, q } from '@/lib/db'
import { clientIp, fail, guard, json, parseBody } from '@/lib/http'
import { leadPatchSchema, leadSchema, leadStage } from '@/lib/validate'
import { z } from 'zod'
import { leadQuota } from '@/lib/limits'
import { emit } from '@/lib/orchestrator'
import { notify } from '@/lib/notify'

export const dynamic = 'force-dynamic'

const listQuery = z.object({
  stage: z.enum(leadStage).optional(),
  source: z.string().max(40).optional(),
  search: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).max(100000).optional().default(0),
})

export async function GET(req: Request) {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')

  const params = Object.fromEntries(new URL(req.url).searchParams)
  const parsed = listQuery.safeParse(params)
  if (!parsed.success) return fail(422, 'bad_query', 'Check the filters.')

  const filters: string[] = ['workspace_id = $1']
  const values: unknown[] = [session.workspaceId]
  if (parsed.data.stage) { values.push(parsed.data.stage); filters.push(`stage = $${values.length}`) }
  if (parsed.data.source) { values.push(parsed.data.source); filters.push(`source = $${values.length}`) }
  if (parsed.data.search) {
    values.push(`%${parsed.data.search.toLowerCase()}%`)
    filters.push(`(lower(name) like $${values.length} or lower(coalesce(email,'')) like $${values.length} or coalesce(phone,'') like $${values.length})`)
  }
  values.push(parsed.data.limit)
  const limitAt = values.length
  values.push(parsed.data.offset)

  const rows = await q(
    `select id, source, name, phone, email, company, value, stage, notes, created_at, updated_at, connector_id, assigned_to, lost_reason, first_contact_at
       from leads where ${filters.join(' and ')}
      order by created_at desc limit $${limitAt} offset $${values.length}`,
    values,
  )
  const counts = await q<{ stage: string; n: string }>(`select stage, count(*)::text as n from leads where workspace_id = $1 group by stage`, [session.workspaceId])

  const total = counts.reduce((sum, row) => sum + Number(row.n), 0)
  return json({ items: rows, counts: Object.fromEntries(counts.map((row) => [row.stage, Number(row.n)])), total, offset: parsed.data.offset, limit: parsed.data.limit })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')

  const parsed = await parseBody(req, leadSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  const row = await one<{ id: string }>(
    `insert into leads (workspace_id, source, name, phone, email, company, value, stage, notes, external_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (workspace_id, external_id) where external_id is not null do nothing
     returning id`,
    [session.workspaceId, body.source, body.name, body.phone, body.email, body.company, body.value, body.stage, body.notes, body.externalId ?? null],
  )
  if (!row) return fail(409, 'duplicate', 'That lead is already in this workspace.')

  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'lead.created', target: row.id, ip: clientIp(req), detail: { source: body.source } })
  // the bell honours the workspace preference instead of ringing for everything
  const prefs = await one<{ prefs: Record<string, boolean> }>(`select prefs from workspaces where id = $1`, [session.workspaceId]).catch(() => null)
  if (prefs?.prefs?.notifyNewLead !== false) {
    await notify(session.workspaceId, { title: `New lead: ${body.name ?? 'unnamed'}`, body: `${body.source ?? 'manual'} · ${body.phone ?? ''}`.trim(), href: `/app/leads/${row.id}`, kind: 'lead' }).catch(() => undefined)
  }

  await emit(session.workspaceId, { kind: 'lead.created', leadId: row.id }).catch((problem) => console.error('[emit lead.created]', problem))
  return json({ id: row.id }, { status: 201 })
}

export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')

  const parsed = await parseBody(req, leadPatchSchema)
  if (!parsed.ok) return parsed.response
  const { id, ...rest } = parsed.data

  const sets: string[] = ['updated_at = now()']
  const values: unknown[] = [session.workspaceId, id]
  if (rest.stage) {
    values.push(rest.stage); sets.push(`stage = $${values.length}`)
    // first contact is stamped the first time a lead leaves "new"
    if (rest.stage !== 'new') sets.push('first_contact_at = coalesce(first_contact_at, now())')
  }
  if (typeof rest.lostReason === 'string') { values.push(rest.lostReason); sets.push(`lost_reason = $${values.length}`) }
  if (rest.assignedTo !== undefined) { values.push(rest.assignedTo); sets.push(`assigned_to = $${values.length}`) }
  if (typeof rest.notes === 'string') { values.push(rest.notes); sets.push(`notes = $${values.length}`) }
  if (typeof rest.value === 'number') { values.push(rest.value); sets.push(`value = $${values.length}`) }

  const before = await one<{ stage: string }>(`select stage from leads where id = $1 and workspace_id = $2`, [id, session.workspaceId])
  const row = await one<{ id: string }>(`update leads set ${sets.join(', ')} where workspace_id = $1 and id = $2 returning id`, values)
  if (!row) return fail(404, 'not_found', 'No lead with that id in this workspace.')

  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'lead.updated', target: id, ip: clientIp(req), detail: rest })

  // the bell, if this workspace asked to hear about stage moves
  if (rest.stage && before?.stage !== rest.stage) {
    const stagePrefs = await one<{ prefs: Record<string, boolean> }>(`select prefs from workspaces where id = $1`, [session.workspaceId]).catch(() => null)
    if (stagePrefs?.prefs?.notifyStageChange === true) {
      await notify(session.workspaceId, { title: `${rest.stage} · lead moved`, body: `${before?.stage ?? 'new'} → ${rest.stage}`, href: `/app/leads/${id}`, kind: 'lead' }).catch(() => undefined)
    }
  }

  // a stage move is its own trigger; the workflow can filter on which stage it landed in
  if (rest.stage && before?.stage !== rest.stage) {
    await emit(session.workspaceId, { kind: 'lead.stage_changed', leadId: id, stage: rest.stage }).catch((problem) => console.error('[emit stage_changed]', problem))
  }
  return json({ ok: true })
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can delete a lead.')

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return fail(422, 'missing_id', 'Which lead?')
  const row = await one<{ id: string }>(`delete from leads where workspace_id = $1 and id = $2 returning id`, [session.workspaceId, id])
  if (!row) return fail(404, 'not_found', 'No lead with that id.')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'lead.deleted', target: id, ip: clientIp(req) })
  return json({ ok: true })
}
