import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hashToken } from '@/lib/crypto'
import { one } from '@/lib/db'
import { clientIp, fail, guard, json, readJsonObject } from '@/lib/http'
import { limit } from '@/lib/ratelimit'

export const dynamic = 'force-dynamic'

/** Accept an invite. The signed-in email must match the invited email. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in first, then open the link again.')
  const gate = await limit(`invite-accept:${session.userId}`, 10, 10 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many invite attempts. Try again later.')

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { token?: unknown }
  if (typeof body.token !== 'string' || body.token.length < 20 || body.token.length > 200) {
    return fail(422, 'missing_token', 'That invite link is incomplete or invalid.')
  }

  const invite = await one<{ id: string; workspace_id: string; email: string; role: string }>(
    `select id, workspace_id, email, role from invites
      where token_hash = $1 and accepted_at is null and expires_at > now()`,
    [hashToken(body.token)],
  )
  if (!invite) return fail(404, 'bad_invite', 'That invite has expired or was already used.')
  if (invite.email.toLowerCase() !== session.email.toLowerCase()) {
    return fail(403, 'wrong_account', `That invite was sent to ${invite.email}. Sign in with that address.`)
  }

  await one(`insert into memberships (workspace_id, user_id, role) values ($1,$2,$3) on conflict (workspace_id, user_id) do nothing`, [invite.workspace_id, session.userId, invite.role])
  await one(`update invites set accepted_at = now() where id = $1 and workspace_id = $2`, [invite.id, invite.workspace_id])
  await audit({ workspaceId: invite.workspace_id, actor: session.email, action: 'auth.login', ip: clientIp(req), detail: { joined: true, role: invite.role } })
  return json({ ok: true, workspaceId: invite.workspace_id })
}
