import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import { destroyAllSessions, getSession } from '@/lib/auth'
import { clientIp, fail, guard, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

/** Sign out everywhere: every session row for this user, including this one. */
export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')

  await destroyAllSessions(session.userId)
  const jar = await cookies()
  jar.delete('leads_session')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'auth.logout', ip: clientIp(req), detail: { allSessions: true } })
  return json({ ok: true })
}
