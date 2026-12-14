import { getSession } from '@/lib/auth'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured } from '@/lib/http'
import { emit, type Graph } from '@/lib/orchestrator'

export const dynamic = 'force-dynamic'

/** Dry run: execute this workflow against a real lead, and return the log line by line. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const body = (await req.json().catch(() => ({}))) as { workflowId?: string; leadId?: string }
  if (!body.workflowId) return fail(422, 'missing_workflow', 'Which automation?')

  const workflow = await one<{ id: string; graph: Graph }>(
    `select id, graph from workflows where id = $1 and workspace_id = $2`, [body.workflowId, session.workspaceId])
  if (!workflow) return fail(404, 'not_found', 'No such automation.')

  const lead = body.leadId
    ? await one<{ id: string }>(`select id from leads where id = $1 and workspace_id = $2`, [body.leadId, session.workspaceId])
    : await one<{ id: string }>(`select id from leads where workspace_id = $1 order by created_at desc limit 1`, [session.workspaceId])
  if (!lead) return fail(409, 'no_lead', 'Add a lead first — a dry run needs something to run against.')

  // run it for real, then hand back the run row so the log is the truth, not a simulation
  await emit(session.workspaceId, { kind: workflow.graph.trigger.kind, leadId: lead.id })
  const run = await one<{ id: string; status: string; log: unknown[]; error: string | null }>(
    `select id, status, log, error from workflow_runs where workflow_id = $1 order by started_at desc limit 1`, [workflow.id])
  return json({ ok: true, leadId: lead.id, run, at: clientIp(req) })
}
