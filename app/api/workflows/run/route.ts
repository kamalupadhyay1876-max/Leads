import { getSession } from '@/lib/auth'
import { hasDb, one } from '@/lib/db'
import { fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { previewWorkflow } from '@/lib/workflow-logic'

export const dynamic = 'force-dynamic'

/**
 * Read-only workflow preview.
 *
 * The old implementation called emit() from a button labelled "Test", which could send
 * real WhatsApp/email messages, place calls, and mutate lead records. Preview must never
 * execute actions. Actual workflow execution remains event-driven through the orchestrator.
 */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  const gate = await limit(`workflow-preview:${session.userId}`, 30, 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many workflow previews. Wait a moment.')
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { workflowId?: string; leadId?: string }
  if (!body.workflowId || typeof body.workflowId !== 'string') return fail(422, 'missing_workflow', 'Which automation?')

  const workflow = await one<{ id: string; graph: unknown }>(
    `select id, graph from workflows where id = $1 and workspace_id = $2`,
    [body.workflowId, session.workspaceId],
  )
  if (!workflow) return fail(404, 'not_found', 'No such automation.')

  const lead = body.leadId
    ? await one<{ id: string; name: string | null; phone: string | null; email: string | null; source: string | null; stage: string | null; value: number | string | null }>(
      `select id, name, phone, email, source, stage, value from leads where id = $1 and workspace_id = $2`,
      [body.leadId, session.workspaceId],
    )
    : await one<{ id: string; name: string | null; phone: string | null; email: string | null; source: string | null; stage: string | null; value: number | string | null }>(
      `select id, name, phone, email, source, stage, value from leads where workspace_id = $1 order by created_at desc limit 1`,
      [session.workspaceId],
    )
  if (!lead) return fail(409, 'no_lead', 'Add a lead first — a preview needs a real lead record.')

  const preview = previewWorkflow(workflow.graph, lead)
  if (!preview.ok) return fail(422, 'bad_graph', preview.error)
  return json({
    ok: true,
    mode: 'preview',
    leadId: lead.id,
    preview,
    note: 'Preview only. No messages, calls, webhooks, payments, or record changes were executed.',
  })
}
