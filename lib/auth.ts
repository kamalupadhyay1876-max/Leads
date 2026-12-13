import { cookies } from 'next/headers'
import { hashToken, newToken } from './crypto'
import { one, q } from './db'

export const COOKIE = 'leads_session'
const IDLE_MS = 1000 * 60 * 60 * 12
const ABSOLUTE_MS = 1000 * 60 * 60 * 24 * 30

export type IdentitySession = {
  sessionId: string
  userId: string
  email: string
  name: string
}

export type Session = IdentitySession & {
  workspaceId: string
  workspaceName: string
  role: string
}

export async function createSession(userId: string, meta: { ip: string; userAgent: string }) {
  const token = newToken()
  const expires = new Date(Date.now() + IDLE_MS)
  const absolute = new Date(Date.now() + ABSOLUTE_MS)
  await q(
    'insert into sessions (user_id, token_hash, expires_at, absolute_expires_at, ip, user_agent) values ($1,$2,$3,$4,$5,$6)',
    [userId, hashToken(token), expires, absolute, meta.ip.slice(0, 60), meta.userAgent.slice(0, 200)],
  )
  return { token, expires }
}

/**
 * Resolve the authenticated person independently of any customer workspace.
 * Platform operators may intentionally have no workspace membership.
 */
export async function getIdentity(): Promise<IdentitySession | null> {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (!token) return null
  const row = await one<{
    session_id: string; user_id: string; email: string; name: string; disabled_at: string | null
  }>(
    `select s.id as session_id,u.id as user_id,u.email,u.name,u.disabled_at
       from sessions s join users u on u.id=s.user_id
      where s.token_hash=$1 and s.expires_at>now() and s.absolute_expires_at>now()
      limit 1`,
    [hashToken(token)],
  )
  if (!row || row.disabled_at) return null
  await q(
    "update sessions set last_seen_at=now(),expires_at=least(now()+interval '12 hours',absolute_expires_at) where id=$1",
    [row.session_id],
  )
  return { sessionId: row.session_id, userId: row.user_id, email: row.email, name: row.name }
}

/** Resolve an authenticated identity into one active, server-verified workspace membership. */
export async function getSession(): Promise<Session | null> {
  const identity = await getIdentity()
  if (!identity) return null
  const row = await one<{
    workspace_id: string; workspace_name: string; role: string
  }>(
    `select w.id as workspace_id,w.name as workspace_name,m.role
       from memberships m
       join workspaces w on w.id=m.workspace_id
      where m.user_id=$1 and w.status='active'
      order by case when m.workspace_id=(select active_workspace_id from sessions where id=$2) then 0 else 1 end,
               m.created_at asc
      limit 1`,
    [identity.userId, identity.sessionId],
  )
  if (!row) return null
  await q(
    'update sessions set active_workspace_id=$2 where id=$1 and active_workspace_id is distinct from $2',
    [identity.sessionId, row.workspace_id],
  )
  return {
    ...identity,
    workspaceId: row.workspace_id,
    workspaceName: row.workspace_name,
    role: row.role,
  }
}

export async function destroySession(sessionId: string) {
  await q('delete from sessions where id=$1', [sessionId])
}

export async function destroyAllSessions(userId: string) {
  await q('delete from sessions where user_id=$1', [userId])
}

export const cookieOptions = (expires: Date) => ({
  name: COOKIE, httpOnly: true, secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const, path: '/', expires,
})
