import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { apiKeyPrefix, hashToken, newApiKey } from '@/lib/crypto'
import { one, q } from '@/lib/db'
import { clientIp, fail, guard, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!['owner', 'admin'].includes(session.role)) return fail(403, 'forbidden', 'Workspace admin required.')
  const rows = await q(
    `select id, label, prefix, created_at, last_used_at, revoked_at from api_keys where workspace_id = $1 order by created_at desc`,
    [session.workspaceId],
  )
  return json({ items: rows })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can create keys.')

  const body = (await req.json().catch(() => ({}))) as { label?: string }
  const key = newApiKey()
  const created = await one<{ id: string }>(
    `insert into api_keys (workspace_id, label, prefix, key_hash, created_by) values ($1,$2,$3,$4,$5) returning id`,
    [session.workspaceId, (body.label ?? 'key').slice(0, 40), apiKeyPrefix(key), hashToken(key), session.userId],
  )
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'apikey.created', target: created?.id, ip: clientIp(req) })
  // the only time the full key is ever returned
  return json({ id: created?.id, key, note: 'Copy it now. Only the hash is stored.' }, { status: 201 })
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!['owner', 'admin'].includes(session.role)) return fail(403, 'forbidden', 'Workspace admin required.')
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return fail(422, 'missing_id', 'Which key?')
  const row = await one<{ id: string }>(
    `update api_keys set revoked_at = now() where id = $1 and workspace_id = $2 and revoked_at is null returning id`,
    [id, session.workspaceId],
  )
  if (!row) return fail(404, 'not_found', 'No key with that id.')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'apikey.revoked', target: id, ip: clientIp(req) })
  return json({ ok: true })
}
