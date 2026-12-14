import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { apiKeyPrefix, hashToken, newApiKey } from '@/lib/crypto'
import { one, q } from '@/lib/db'
import { clientIp, fail, guard, json, readJsonObject } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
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
  const gate = await limit(`apikey-create:${session.userId}`, 5, 15 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many API keys created. Try again later.')

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const parsed = z.object({ label: z.string().trim().min(1).max(40).optional() }).safeParse(parsedBody.data)
  if (!parsed.success) return fail(422, 'validation_failed', 'Key label must be 1–40 characters.')
  const body = parsed.data
  const key = newApiKey()
  const created = await one<{ id: string }>(
    `insert into api_keys (workspace_id, label, prefix, key_hash, created_by) values ($1,$2,$3,$4,$5) returning id`,
    [session.workspaceId, body.label ?? 'key', apiKeyPrefix(key), hashToken(key), session.userId],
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
