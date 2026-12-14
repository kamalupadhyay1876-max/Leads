import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured } from '@/lib/http'

export const dynamic = 'force-dynamic'

/** Every live session for this account, with the current one marked. */
export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const items = await q<{ id: string; ip: string | null; user_agent: string | null; created_at: string; last_seen_at: string }>(
    `select id, ip, user_agent, created_at, last_seen_at from sessions
      where user_id = $1 and expires_at > now() and absolute_expires_at > now()
      order by last_seen_at desc limit 50`,
    [session.userId],
  )
  return json({ items: items.map((item) => ({ ...item, current: item.id === session.sessionId })) })
}

/** Revoke one. The current session is allowed too, which is the same as signing out. */
export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const id = new URL(req.url).searchParams.get('id')
  if (!id) return fail(422, 'missing_id', 'Which session?')

  // the user_id predicate is the authorisation: you can only revoke your own
  const rows = await q(`delete from sessions where id = $1 and user_id = $2 returning id`, [id, session.userId])
  if (rows.length === 0) return fail(404, 'not_found', 'That session is already gone.')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'session.revoked', target: id, ip: clientIp(req) })
  return json({ ok: true })
}
