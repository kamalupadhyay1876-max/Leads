import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { deleteSetting, listSettings, PROVIDER_KEYS, setSetting } from '@/lib/settings'
import { getEntitlement, upgradeHint } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  return json({ items: await listSettings(session.workspaceId), keys: PROVIDER_KEYS.map((spec) => spec.key) })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can change credentials.')
  if (!hasDb()) return notConfigured()
  // paid gate, enforced here and not in the UI: hiding a button is a suggestion
  const entitlement = await getEntitlement(session.workspaceId)
  if (!entitlement.features.integrations) {
    return fail(402, 'payment_required', `credentials needs an active plan. ${upgradeHint}`)
  }

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { key?: string; value?: string }
  const allowed = PROVIDER_KEYS.some((spec) => spec.key === body.key)
  if (!allowed) return fail(422, 'unknown_key', 'That is not a key this app uses.')
  if (!body.value || body.value.trim().length < 4) return fail(422, 'too_short', 'That value looks too short.')

  await setSetting(session.workspaceId, body.key as string, body.value, session.userId)
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'apikey.created', target: body.key, ip: clientIp(req), detail: { credential: true } })
  return json({ ok: true, note: 'Saved and encrypted. No redeploy needed.' }, { status: 201 })
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can remove credentials.')
  if (!hasDb()) return notConfigured()

  const key = new URL(req.url).searchParams.get('key')
  if (!key) return fail(422, 'missing_key', 'Which key?')
  await deleteSetting(session.workspaceId, key)
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'apikey.revoked', target: key, ip: clientIp(req) })
  return json({ ok: true })
}
