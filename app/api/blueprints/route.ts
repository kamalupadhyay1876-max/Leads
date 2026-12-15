import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { BLUEPRINTS, blueprintFor } from '@/lib/blueprints'
import { listSettings } from '@/lib/settings'
import { getEntitlement, upgradeHint } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

/** The catalogue, annotated with what this workspace already has. */
export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()


  const settings = await listSettings(session.workspaceId)
  const have = new Set<string>(settings.filter((item) => item.source !== 'missing').map((item) => item.key))
  const installed = new Set(
    (await q<{ name: string }>(`select name from workflows where workspace_id = $1`, [session.workspaceId])).map((row) => row.name),
  )

  return json({
    items: BLUEPRINTS.map((blueprint) => ({
      ...blueprint,
      missing: blueprint.needs.filter((key) => !have.has(key)),
      installed: installed.has(blueprint.name),
      needsConfig: Boolean(blueprint.needsConfig),
    })),
  })
}

/** One click installs the graph as a real workflow; nothing else to configure. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can install automations.')
  if (!hasDb()) return notConfigured()
  // paid gate, enforced here and not in the UI: hiding a button is a suggestion
  const entitlement = await getEntitlement(session.workspaceId)
  if (!entitlement.features.automations) {
    return fail(402, 'payment_required', `automations needs an active plan. ${upgradeHint}`)
  }

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { blueprintId?: string }
  const blueprint = blueprintFor(body.blueprintId ?? '')
  if (!blueprint) return fail(422, 'unknown_blueprint', 'No such blueprint.')

  const currentCount = await q<{ count: string }>(`select count(*)::text as count from workflows where workspace_id = $1`, [session.workspaceId])
  if (entitlement.status === 'trial' && Number(currentCount[0]?.count ?? 0) >= 1) return fail(409, 'plan_limit', 'Trial includes 1 automation. Upgrade for more.')

  const existing = await q(`select id from workflows where workspace_id = $1 and name = $2`, [session.workspaceId, blueprint.name])
  if (existing.length > 0) return fail(409, 'already_installed', 'That one is already in your automations.')

  const settings = await listSettings(session.workspaceId)
  const have = new Set<string>(settings.filter((item) => item.source !== 'missing').map((item) => item.key))
  const missing = blueprint.needs.filter((key) => !have.has(key))
  // Never activate a workflow that cannot run safely yet. Missing provider credentials or
  // a required user-supplied endpoint leave it installed but disabled until the owner configures it.
  const enabled = missing.length === 0 && !blueprint.needsConfig

  const created = await q<{ id: string }>(
    `insert into workflows (workspace_id, name, graph, enabled, created_by) values ($1,$2,$3,$4,$5) returning id`,
    [session.workspaceId, blueprint.name, JSON.stringify(blueprint.graph), enabled, session.userId],
  )
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'workflow.created', target: created[0]?.id ?? null, ip: clientIp(req), detail: { blueprint: blueprint.id, enabled, missing } })

  return json({
    ok: true,
    id: created[0]?.id,
    missing,
    enabled,
    note: enabled
      ? 'Installed and enabled. It runs on the next matching event.'
      : `Installed safely but left disabled. Add ${missing.length ? missing.join(', ') : 'the required endpoint/configuration'} under Settings, then enable it when ready.`,
  }, { status: 201 })
}
