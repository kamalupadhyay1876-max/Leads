import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { one } from '@/lib/db'
import { clientIp, fail, guard, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

/**
 * Proves a connector works, using the connector's own public URL — so what is tested is the
 * exact path a real submission takes, including the key check and the field mapping.
 */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!['owner', 'admin'].includes(session.role)) return fail(403, 'forbidden', 'Workspace admin required.')

  const body = (await req.json().catch(() => ({}))) as { id?: string }
  if (!body.id) return fail(422, 'missing_id', 'Which connector?')

  const connector = await one<{ id: string; kind: string; hook_key: string | null; status: string }>(
    `select id, kind, hook_key, status from connectors where id = $1 and workspace_id = $2 and revoked_at is null`,
    [body.id, session.workspaceId],
  )
  if (!connector) return fail(404, 'not_found', 'No connector with that id in this workspace.')
  if (!connector.hook_key) return fail(409, 'no_hook', 'This connector receives data from the provider, not from a URL. There is nothing to test from here.')
  if (connector.status !== 'active') return fail(409, 'paused', 'This connector is paused.')

  const origin = process.env.APP_URL ?? new URL(req.url).origin
  const response = await fetch(`${origin}/api/hooks/${connector.hook_key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test lead',
      phone: '+919999900000',
      email: 'test@example.com',
      message: 'Sent from the dashboard to prove this connector works. Delete it after.',
      external_id: `test-${Date.now()}`,
    }),
  })

  const result = (await response.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: { message?: string } }
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'connector.created', target: connector.id, ip: clientIp(req), detail: { test: response.status } })

  if (!response.ok) return fail(502, 'test_failed', result.error?.message ?? `The intake answered ${response.status}.`)
  return json({ ok: true, leadId: result.id ?? null, note: 'A test lead is now in your inbox.' })
}
