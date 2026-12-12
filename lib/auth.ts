import { cookies } from 'next/headers'
import { hashToken, newToken } from './crypto'
import { one, q } from './db'

export const COOKIE = 'leads_session'
const IDLE_MS = 1000 * 60 * 60 * 12
const ABSOLUTE_MS = 1000 * 60 * 60 * 24 * 30

export type Session = {
  sessionId: string
  userId: string
  email: string
  name: string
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

/** Every protected route resolves identity and workspace status from the database. */
export async function getSession(): Promise<Session | null> {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (!token) return null
  const row = await one<{
    session_id: string; user_id: string; email: string; name: string
    workspace_id: string; workspace_name: string; role: string
    disabled_at: string | null; workspace_status: string
  }>(
    `select s.id as session_id,u.id as user_id,u.email,u.name,w.id as workspace_id,w.name as workspace_name,
            m.role,u.disabled_at,w.status as workspace_status
       from sessions s join users u on u.id=s.user_id
       join memberships m on m.user_id=u.id and m.workspace_id=coalesce(
         (select mx.workspace_id from memberships mx join workspaces mw on mw.id=mx.workspace_id
           where mx.user_id=u.id and mx.workspace_id=s.active_workspace_id and mw.status='active' limit 1),
         (select mx.workspace_id from memberships mx join workspaces mw on mw.id=mx.workspace_id
           where mx.user_id=u.id and mw.status='active' order by mx.created_at asc limit 1)
       ) join workspaces w on w.id=m.workspace_id
      where s.token_hash=$1 and s.expires_at>now() and s.absolute_expires_at>now()
      limit 1`,
    [hashToken(token)],
  )
  if (!row || row.disabled_at || row.workspace_status !== 'active') return null
  await q('update sessions set last_seen_at=now(),expires_at=least(now()+interval \'12 hours\',absolute_expires_at) where id=$1', [row.session_id])
  return {
    sessionId: row.session_id, userId: row.user_id, email: row.email, name: row.name,
    workspaceId: row.workspace_id, workspaceName: row.workspace_name, role: row.role,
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
