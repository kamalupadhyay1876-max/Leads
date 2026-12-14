import { getSession } from '@/lib/auth'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const items = await q(
    `select id, kind, title, body, href, read_at, created_at from notifications
      where workspace_id = $1 order by created_at desc limit 30`,
    [session.workspaceId],
  )
  const unread = items.filter((item) => !item.read_at).length
  return json({ items, unread })
}

/** Mark one, or all, as read. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { id?: string; all?: boolean }
  if (body.all) {
    await q(`update notifications set read_at = now() where workspace_id = $1 and read_at is null`, [session.workspaceId])
    return json({ ok: true, at: clientIp(req) })
  }
  if (!body.id) return fail(422, 'missing_id', 'Which one?')
  await q(`update notifications set read_at = now() where id = $1 and workspace_id = $2`, [body.id, session.workspaceId])
  return json({ ok: true })
}
