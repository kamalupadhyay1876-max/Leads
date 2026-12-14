import { getSession } from '@/lib/auth'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured } from '@/lib/http'
import { idleLeads } from '@/lib/calling'
import { emit, type Graph } from '@/lib/orchestrator'

export const dynamic = 'force-dynamic'

/**
 * The clock. `lead.idle` cannot fire on an event, so something has to look.
 * Call this from a cron (Railway: a scheduled job hitting this URL with the secret header).
 */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const secret = req.headers.get('x-sweep-secret') ?? ''
  const expected = process.env.SWEEP_SECRET ?? ''
  const session = await getSession().catch(() => null)

  if (!session && (!expected || secret !== expected)) {
    return fail(401, 'unauthorised', 'Sign in, or send the sweep secret.')
  }
  if (!hasDb()) return notConfigured()

  const workspaces = session
    ? [session.workspaceId]
    : (await q<{ id: string }>(`select id from workspaces where suspended_at is null`)).map((row) => row.id)

  let fired = 0
  for (const workspaceId of workspaces) {
    const idle = await q<{ id: string; graph: Graph }>(
      `select id, graph from workflows where workspace_id = $1 and enabled and graph->'trigger'->>'kind' = 'lead.idle'`,
      [workspaceId],
    )
    for (const workflow of idle) {
      const days = Number((workflow.graph.trigger as { days?: number }).days ?? 3)
      const leads = await idleLeads(workspaceId, days)
      for (const lead of leads) fired += await emit(workspaceId, { kind: 'lead.idle', leadId: lead.id })
    }
  }

  return json({ ok: true, workspaces: workspaces.length, fired, at: clientIp(req) })
}
