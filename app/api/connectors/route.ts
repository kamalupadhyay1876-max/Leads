import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { CONNECTORS, specFor } from '@/lib/connectors'
import { getAppSecret } from '@/lib/app-secrets'
import { newToken } from '@/lib/crypto'
import { one, q } from '@/lib/db'
import { clientIp, fail, guard, json, parseBody } from '@/lib/http'
import { createConnectorSchema } from '@/lib/validate'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')

  const rows = await q<{ id: string; kind: string; label: string; status: string; hook_key: string | null; last_event_at: string | null; created_at: string }>(
    `select id, kind, label, status, hook_key, last_event_at, created_at from connectors
      where workspace_id = $1 and revoked_at is null order by created_at desc`,
    [session.workspaceId],
  )

  return json({
    available: await Promise.all(CONNECTORS.map(async (spec) => {
      const required = [...(spec.oauth?.env ?? []), ...(spec.needsEnv ?? [])]
      const missing: string[] = []
      for (const key of required) {
        const stored = await getAppSecret(key as Parameters<typeof getAppSecret>[0])
        if (!stored && !process.env[key]) missing.push(key)
      }
      return { kind: spec.kind, name: spec.name, blurb: spec.blurb, oauth: Boolean(spec.oauth), missing }
    })),
    connected: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      label: row.label,
      status: row.status,
      hookUrl: row.hook_key ? `/api/hooks/${row.hook_key}` : null,
      lastEventAt: row.last_event_at,
      createdAt: row.created_at,
    })),
  })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!['owner', 'admin'].includes(session.role)) return fail(403, 'forbidden', 'Workspace admin required.')

  const parsed = await parseBody(req, createConnectorSchema)
  if (!parsed.ok) return parsed.response
  const spec = specFor(parsed.data.kind)
  if (!spec) return fail(422, 'unknown_kind', 'Unknown connector type.')

  if (spec.oauth) {
    const required = [...(spec.oauth.env ?? []), ...(spec.needsEnv ?? [])]
    const missing: string[] = []
    for (const key of required) {
      const stored = await getAppSecret(key as Parameters<typeof getAppSecret>[0])
      if (!stored && !process.env[key]) missing.push(key)
    }
    if (missing.length > 0) {
      return fail(409, 'needs_credentials', `Add ${missing.join(' and ')} to the server environment, then connect again. Those are your own ${spec.oauth.provider === 'google' ? 'Google' : 'Meta'} app credentials — nobody else can issue them.`)
    }
    // OAuth connectors are created by the callback once the provider returns a code
    return json({ next: `/api/oauth/${parsed.data.kind}?label=${encodeURIComponent(parsed.data.label)}`, kind: parsed.data.kind })
  }

  const hookKey = parsed.data.kind === 'webhook' || parsed.data.kind === 'whatsapp' ? newToken().slice(0, 32) : null
  const created = await one<{ id: string }>(
    `insert into connectors (workspace_id, kind, label, hook_key, status) values ($1,$2,$3,$4,'active') returning id`,
    [session.workspaceId, parsed.data.kind, parsed.data.label, hookKey],
  )
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'connector.created', target: created?.id, ip: clientIp(req), detail: { kind: parsed.data.kind } })

  return json({ connector: { id: created?.id, kind: parsed.data.kind, hookUrl: hookKey ? `/api/hooks/${hookKey}` : null } }, { status: 201 })
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!['owner', 'admin'].includes(session.role)) return fail(403, 'forbidden', 'Workspace admin required.')

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return fail(422, 'missing_id', 'Which connector?')

  const removed = await one<{ id: string }>(
    `update connectors set revoked_at = now(), status = 'paused'
      where id = $1 and workspace_id = $2 and revoked_at is null returning id`,
    [id, session.workspaceId],
  )
  if (!removed) return fail(404, 'not_found', 'No connector with that id in this workspace.')

  await q(`update oauth_connections set revoked_at = now() where connector_id = $1 and workspace_id = $2`, [id, session.workspaceId])
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'connector.revoked', target: id, ip: clientIp(req) })
  return json({ ok: true })
}
