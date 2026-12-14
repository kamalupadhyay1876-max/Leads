import { audit } from '@/lib/audit'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { requirePlatformAdmin } from '@/lib/platform'

export const dynamic = 'force-dynamic'

/** Suspend or restore a business. Suspension blocks sign-in to that workspace, not the whole platform. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const { session, response } = await requirePlatformAdmin()
  if (response) return response
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { workspaceId?: string; action?: string }
  if (!body.workspaceId) return fail(422, 'missing_workspace', 'Which business?')
  if (body.action !== 'suspend' && body.action !== 'restore') return fail(422, 'bad_action', 'Suspend or restore.')

  const suspended = body.action === 'suspend'
  const rows = await q(
    `update workspaces set suspended_at = ${suspended ? 'now()' : 'null'} where id = $1 returning id`,
    [body.workspaceId],
  )
  if (rows.length === 0) return fail(404, 'not_found', 'No such business.')

  await audit({ workspaceId: body.workspaceId, actor: session!.email, action: suspended ? 'platform.suspended' : 'platform.restored', ip: clientIp(req) })
  return json({ ok: true, suspended })
}
