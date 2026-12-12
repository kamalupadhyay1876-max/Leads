import { audit } from '@/lib/audit'
import { getAppSecret } from '@/lib/app-secrets'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { one, q } from '@/lib/db'
import { clientIp, fail, json, notConfigured } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { hasDb } from '@/lib/db'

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

  const type = req.headers.get('content-type') ?? ''
  const rawBody = await req.text()
  if (connector.kind === 'whatsapp' || connector.kind === 'meta_lead_ads') {
    const appSecret = await getAppSecret('META_APP_SECRET') ?? process.env.META_APP_SECRET
    const supplied = req.headers.get('x-hub-signature-256') ?? ''
    if (!appSecret || !/^sha256=[a-f0-9]{64}$/i.test(supplied)) {
      return fail(401, 'bad_signature', 'A valid Meta webhook signature is required.')
    }
    const expected = `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`
    const left = Buffer.from(supplied)
    const right = Buffer.from(expected)
    if (left.length !== right.length || !timingSafeEqual(left, right)) {
      return fail(401, 'bad_signature', 'A valid Meta webhook signature is required.')
    }
  }
  let body: Record<string, unknown> = {}
  try {
    if (type.includes('application/json')) body = JSON.parse(rawBody) as Record<string, unknown>
    else if (type.includes('form')) body = Object.fromEntries(new URLSearchParams(rawBody).entries())
    else body = { raw: rawBody }
  } catch {
    return fail(400, 'bad_body', 'Send valid JSON or form data.')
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

  await q(`update connectors set last_event_at = now() where id = $1`, [connector.id])
  await audit({ workspaceId: connector.workspace_id, actor: `hook:${connector.kind}`, action: 'lead.created', target: row?.id ?? null, ip, detail: { connector: connector.id, duplicate: !row } })

  if (!row) return json({ ok: true, duplicate: true }, { status: 200 })
  return json({ ok: true, id: row.id }, { status: 201 })
}

/** WhatsApp Cloud API verification handshake. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!hasDb()) return notConfigured()
  const { key } = await params
  const url = new URL(req.url)
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge') ?? ''

  const connector = await one<{ id: string }>(`select id from connectors where hook_key = $1 and revoked_at is null`, [key])
  if (!connector) return fail(404, 'unknown_hook', 'This intake URL is not active.')
  const expected = await getAppSecret('WHATSAPP_VERIFY_TOKEN') ?? process.env.WHATSAPP_VERIFY_TOKEN
  if (mode !== 'subscribe' || !token || !expected || token !== expected) return fail(403, 'verify_failed', 'Verification token does not match.')

  return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } })
}
