import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject, safe } from '@/lib/http'
import { blueprintFor } from '@/lib/blueprints'
import { templateFor } from '@/lib/bot-templates'
import { packFor } from '@/lib/starter-packs'
import { PROVIDER_KEYS, setSetting } from '@/lib/settings'
import { getEntitlement, upgradeHint } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

/**
 * One request does the whole setup: save the credentials, install the pack's automations, and
 * attach the bot. Anything missing is reported by name rather than failing the whole thing.
 */
async function postSetup(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can run setup.')
  if (!hasDb()) return notConfigured()

  // paid gate, enforced here and not in the UI: hiding a button is a suggestion
  const entitlement = await getEntitlement(session.workspaceId)
  if (!entitlement.features.automations) {
    return fail(402, 'payment_required', `setup needs an active plan. ${upgradeHint}`)
  }

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as {
    packId?: string
    credentials?: Record<string, string>
    channels?: string[]
    botChannel?: string
  }

  const pack = packFor(body.packId ?? '')
  if (!pack) return fail(422, 'unknown_pack', 'Pick a business type.')

  const saved: string[] = []
  const rejected: string[] = []
  const allowed = new Set(PROVIDER_KEYS.map((item) => item.key as string))

  for (const [key, value] of Object.entries(body.credentials ?? {})) {
    if (!value?.trim()) continue
    if (!allowed.has(key)) { rejected.push(key); continue }
    await setSetting(session.workspaceId, key, value, session.userId)
    saved.push(key)
  }

  // install the pack's automations, skipping any already there
  const existing = new Set((await q<{ name: string }>(`select name from workflows where workspace_id = $1`, [session.workspaceId])).map((row) => row.name))
  const installed: string[] = []
  for (const id of pack.blueprints) {
    const blueprint = blueprintFor(id)
    if (!blueprint || existing.has(blueprint.name)) continue
    await q(
      `insert into workflows (workspace_id, name, graph, enabled, created_by) values ($1,$2,$3,true,$4)`,
      [session.workspaceId, blueprint.name, JSON.stringify(blueprint.graph), session.userId],
    )
    installed.push(blueprint.name)
  }

  // attach the bot; whether it goes live depends on credentials, which the bot route already judges
  const template = templateFor(pack.botTemplate)
  let botStatus = 'not_set'
  if (template) {
    const channel = body.botChannel === 'instagram' ? 'instagram' : 'whatsapp'
    const have = new Set(
      (await q<{ key: string }>(`select key from app_settings where workspace_id = $1`, [session.workspaceId])).map((row) => row.key),
    )
    const required = channel === 'whatsapp'
      ? ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN']
      : ['META_APP_ID', 'META_APP_SECRET']
    const missing = required.filter((key) => !have.has(key) && !process.env[key])
    botStatus = missing.length === 0 ? 'ready_to_subscribe' : 'needs_credentials'
    await q(
      `insert into bots (workspace_id, channel, template, status, last_error)
       values ($1,$2,$3,$4,$5)
       on conflict (workspace_id, channel) do update set template = excluded.template, status = excluded.status, last_error = excluded.last_error, updated_at = now()`,
      [session.workspaceId, channel, template.id, botStatus, missing.length ? `Missing ${missing.join(', ')}` : null],
    )
  }

  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'platform.bootstrapped', ip: clientIp(req), detail: { setup: pack.id, saved: saved.length, installed: installed.length } })

  return json({
    ok: true,
    pack: pack.name,
    credentialsSaved: saved,
    rejectedKeys: rejected,
    automationsInstalled: installed,
    bot: { template: template?.name ?? null, status: botStatus },
    next: botStatus === 'ready_to_subscribe'
      ? 'Open Bots and press set up once more — that subscribes your webhook with Meta and turns it live.'
      : `Add ${pack.credentials.filter((key) => !saved.includes(key)).join(', ') || 'the remaining credentials'} under Settings to finish.`,
  }, { status: 201 })
}

export const POST = safe(postSetup)
