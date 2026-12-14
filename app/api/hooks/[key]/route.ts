import { timingSafeEqual } from 'node:crypto'
import { audit } from '@/lib/audit'
import { one, q } from '@/lib/db'
import { clientIp, fail, json, notConfigured, readJsonObject, readFormData, readTextBody } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { hasDb } from '@/lib/db'
import { leadQuota } from '@/lib/limits'
import { emit } from '@/lib/orchestrator'
import { resolveCredential } from '@/lib/settings'

export const dynamic = 'force-dynamic'

/**
 * The public intake. No session, no cookie: the key in the URL is the credential, so it is
 * unguessable (128 bits), rate limited, and revocable from the dashboard.
 */
const pick = (source: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = source[key] ?? source[key.toLowerCase()] ?? source[key.toUpperCase()]
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 200)
    if (typeof value === 'number') return String(value)
  }
  return ''
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!hasDb()) return notConfigured()
  const { key } = await params
  const ip = clientIp(req)
  const gate = await limit(`hook:${key}:${ip}`, 60, 60_000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many submissions.')

  const connector = await one<{ id: string; workspace_id: string; kind: string; status: string }>(
    `select id, workspace_id, kind, status from connectors where hook_key = $1 and revoked_at is null`,
    [key],
  )
  if (!connector) return fail(404, 'unknown_hook', 'This intake URL is not active.')
  if (connector.status !== 'active') return fail(409, 'paused', 'This connector is paused.')

  // the plan limit is enforced here, at the door, not in the dashboard
  const quota = await leadQuota(connector.workspace_id)
  if (!quota.ok) {
    return fail(402, 'plan_limit', `This workspace has used all ${quota.limit} leads on the ${quota.plan.name} plan this month. Nothing has been lost — upgrade in Billing and intake resumes immediately.`)
  }

  const type = req.headers.get('content-type') ?? ''
  let body: Record<string, unknown> = {}
  if (type.includes('application/json')) {
    const parsed = await readJsonObject(req)
    if (!parsed.ok) return parsed.response
    body = parsed.data
  } else if (type.includes('form')) {
    const parsed = await readFormData(req)
    if (!parsed.ok) return parsed.response
    body = Object.fromEntries(parsed.data.entries())
  } else {
    const parsed = await readTextBody(req)
    if (!parsed.ok) return parsed.response
    body = { raw: parsed.data }
  }

  const name = pick(body, ['name', 'full_name', 'fullName', 'customer_name', 'firstName'])
  const phone = pick(body, ['phone', 'mobile', 'phone_number', 'contact', 'whatsapp'])
  const email = pick(body, ['email', 'email_address', 'mail'])
  if (!name && !phone && !email) return fail(422, 'nothing_useful', 'Send at least a name, phone or email.')

  const externalId = pick(body, ['id', 'lead_id', 'leadId', 'external_id', 'submission_id']) || null
  const value = Number(pick(body, ['value', 'budget', 'amount']) || 0)

  const row = await one<{ id: string }>(
    `insert into leads (workspace_id, connector_id, source, name, phone, email, company, value, notes, external_id, payload)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     on conflict (workspace_id, external_id) where external_id is not null do nothing
     returning id`,
    [
      connector.workspace_id, connector.id, connector.kind,
      name || phone || email, phone, email,
      pick(body, ['company', 'organisation', 'organization']),
      Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), 1_000_000_000) : 0,
      pick(body, ['message', 'notes', 'comment', 'requirement']),
      externalId, JSON.stringify(body).slice(0, 8000),
    ],
  )

  await q(`update connectors set last_event_at = now() where id = $1 and workspace_id = $2`, [connector.id, connector.workspace_id])

  // the lead is stored; now let the workspace's automations react to it
  if (row?.id) await emit(connector.workspace_id, { kind: 'lead.created', leadId: row.id }).catch((problem) => console.error('[emit lead.created]', problem))
  await audit({ workspaceId: connector.workspace_id, actor: `hook:${connector.kind}`, action: 'lead.created', target: row?.id ?? null, ip, detail: { connector: connector.id, duplicate: !row } })

  if (!row) return json({ ok: true, duplicate: true }, { status: 200 })
  return json({ ok: true, id: row.id }, { status: 201 })
}

/** WhatsApp Cloud API verification handshake. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!hasDb()) return notConfigured()
  const { key } = await params
  const ip = clientIp(req)
  const gate = await limit(`hook-verify:${key}:${ip}`, 10, 60_000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many verification attempts.')

  const url = new URL(req.url)
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token') ?? ''
  const challenge = url.searchParams.get('hub.challenge') ?? ''
  if (mode !== 'subscribe' || token.length === 0 || token.length > 512 || challenge.length > 1024) {
    return fail(403, 'verify_failed', 'Verification token does not match.')
  }

  const connector = await one<{ id: string; workspace_id: string }>(
    `select id, workspace_id from connectors where hook_key = $1 and revoked_at is null`, [key],
  )
  if (!connector) return fail(404, 'unknown_hook', 'This intake URL is not active.')
  const expectedToken = await resolveCredential(connector.workspace_id, 'WHATSAPP_VERIFY_TOKEN').catch(() => null)
  const provided = Buffer.from(token)
  const expected = Buffer.from(expectedToken ?? '')
  const matches = expected.length > 0 && provided.length === expected.length && timingSafeEqual(provided, expected)
  if (!matches) return fail(403, 'verify_failed', 'Verification token does not match.')

  return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } })
}
