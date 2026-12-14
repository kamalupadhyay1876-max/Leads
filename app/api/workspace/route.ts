import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'

export const dynamic = 'force-dynamic'

const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'UTC']

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()
  const row = await one<{ name: string; slug: string; timezone: string; prefs: Record<string, boolean>; plan: string }>(
    `select name, slug, timezone, prefs, plan from workspaces where id = $1`, [session.workspaceId])
  return json({ workspace: row, timezones: TIMEZONES, canEdit: session.role !== 'member' })
}

/** Everything here is the owner's own business, so the guard is role, not a support ticket. */
export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can change the workspace.')
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { name?: string; timezone?: string; prefs?: Record<string, boolean> }

  if (body.name !== undefined) {
    const name = body.name.trim()
    if (name.length < 2) return fail(422, 'bad_name', 'A workspace needs a name of at least two characters.')
    if (name.length > 60) return fail(422, 'bad_name', 'Keep it under sixty characters.')
    await q(`update workspaces set name = $1 where id = $2`, [name, session.workspaceId])
  }

  if (body.timezone !== undefined) {
    if (!TIMEZONES.includes(body.timezone)) return fail(422, 'bad_timezone', 'Pick one of the listed time zones.')
    await q(`update workspaces set timezone = $1 where id = $2`, [body.timezone, session.workspaceId])
  }

  if (body.prefs !== undefined) {
    // only the switches that exist, and only true/false — an unknown key is dropped, not stored
    const allowed = ['notifyNewLead', 'notifyStageChange', 'notifyPayment', 'maskPhones']
    const clean: Record<string, boolean> = {}
    for (const key of allowed) if (typeof body.prefs[key] === 'boolean') clean[key] = body.prefs[key]
    await q(`update workspaces set prefs = coalesce(prefs, '{}'::jsonb) || $1::jsonb where id = $2`, [JSON.stringify(clean), session.workspaceId])
  }

  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'workspace.updated', ip: clientIp(req), detail: { fields: Object.keys(body) } })
  return json({ ok: true })
}
