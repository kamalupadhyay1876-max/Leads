import { createHmac, timingSafeEqual } from 'node:crypto'
import { audit } from '@/lib/audit'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, json, notConfigured, readTextBody } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { resolveCredential } from '@/lib/settings'
import { templateFor } from '@/lib/bot-templates'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * The receiver the bot was always missing.
 *
 * One URL per workspace, so a signature can be checked against *that business's* Meta app secret —
 * a shared endpoint would have to trust a payload to tell it which secret to verify with, which is
 * circular. The workspace id is in the path and the HMAC proves the sender.
 */

const graph = (path: string) => `https://graph.facebook.com/v27.0/${path}`

async function secretFor(workspaceId: string, key: string) {
  return resolveCredential(workspaceId, key).catch(() => null)
}

/** Meta's subscription handshake. */
export async function GET(req: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params
  if (!hasDb()) return notConfigured()

  const url = new URL(req.url)
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge') ?? ''

  if (mode !== 'subscribe' || !token) return fail(400, 'bad_handshake', 'Not a subscription request.')

  const expected = await secretFor(workspaceId, 'WHATSAPP_VERIFY_TOKEN')
  if (!expected) return fail(409, 'no_token', 'Set WHATSAPP_VERIFY_TOKEN under Settings → Credentials first.')

  // constant-time compare, so the verify token cannot be guessed a character at a time
  const a = Buffer.from(token)
  const b = Buffer.from(expected)
  const same = a.length === b.length && timingSafeEqual(a, b)
  if (!same) {
    await audit({ workspaceId, actor: 'meta', action: 'auth.login_failed', detail: { webhook: 'verify_token_mismatch' } })
    return fail(403, 'bad_token', 'Verify token does not match.')
  }

  return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain' } })
}

/** Inbound messages. Signature first, parsing second — never the other way round. */
export async function POST(req: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params
  if (!hasDb()) return notConfigured()

  // a webhook is a public door: cap it before it touches the database
  const gate = await limit(`bot:${workspaceId}:${clientIp(req)}`, 120, 60_000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many events.')

  const rawBody = await readTextBody(req)
  if (!rawBody.ok) return rawBody.response
  const raw = rawBody.data
  const signature = req.headers.get('x-hub-signature-256') ?? ''
  const appSecret = await secretFor(workspaceId, 'META_APP_SECRET')
  if (!appSecret) return fail(409, 'no_secret', 'Set META_APP_SECRET under Settings → Credentials first.')

  const expected = 'sha256=' + createHmac('sha256', appSecret).update(raw, 'utf8').digest('hex')
  const provided = Buffer.from(signature)
  const wanted = Buffer.from(expected)
  if (provided.length !== wanted.length || !timingSafeEqual(provided, wanted)) {
    await audit({ workspaceId, actor: 'meta', action: 'auth.login_failed', detail: { webhook: 'bad_signature' } })
    return fail(403, 'bad_signature', 'Signature does not match.')
  }

  const bot = await one<{ channel: string; template: string; status: string }>(
    `select channel, template, status from bots where workspace_id = $1 and channel in ('whatsapp','instagram') order by updated_at desc limit 1`,
    [workspaceId],
  )
  if (!bot) return fail(409, 'no_bot', 'No bot is set up for this workspace.')
  if (bot.status === 'needs_credentials' || bot.status === 'credentials_invalid') {
    return fail(409, 'bot_not_ready', `The bot is ${bot.status}. Finish the credentials under Settings.`)
  }

  const template = templateFor(bot.template)
  const payload = JSON.parse(raw) as {
    entry?: { changes?: { value?: { messages?: { id?: string; from?: string; text?: { body?: string } }[]; metadata?: { phone_number_id?: string } } }[] }[]
  }

  let handled = 0
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value
      for (const message of value?.messages ?? []) {
        const waId = message.from
        const text = message.text?.body ?? ''
        if (!waId) continue

        // one lead per conversation, keyed on the sender so a long thread does not become ten rows
        const existing = await one<{ id: string; notes: string | null }>(
          `select id, notes from leads where workspace_id = $1 and external_id = $2`,
          [workspaceId, `wa:${waId}`],
        )

        if (!existing) {
          await q(
            `insert into leads (workspace_id, source, name, phone, notes, external_id, payload)
             values ($1,'whatsapp',$2,$3,$4,$5,$6)`,
            [workspaceId, `WhatsApp ${waId.slice(-4)}`, waId, text.slice(0, 900), `wa:${waId}`, JSON.stringify({ channel: bot.channel, first: text.slice(0, 200) })],
          )
        } else {
          const notes = `${existing.notes ?? ''}\n${text}`.trim().slice(-1800)
          await q(`update leads set notes = $1, updated_at = now() where id = $2 and workspace_id = $3`, [notes, existing.id, workspaceId])
        }

        // reply: the template greeting on the first turn, a handoff on the second
        const isFirst = !existing
        const reply = isFirst
          ? `${template?.greeting ?? 'Hello, thanks for writing in.'} ${template ? `Could you tell us: ${template.collects[0]}?` : ''}`.trim()
          : 'Noted, thank you. Someone from the team will call you shortly.'

        const accessToken = await secretFor(workspaceId, 'META_ACCESS_TOKEN')
        const phoneNumberId = value?.metadata?.phone_number_id
        if (accessToken && phoneNumberId) {
          await fetch(graph(`${phoneNumberId}/messages`), {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ messaging_product: 'whatsapp', to: waId, type: 'text', text: { body: reply } }),
          }).catch(() => undefined)
        }

        await audit({ workspaceId, actor: `bot:${bot.channel}`, action: 'lead.created', detail: { template: bot.template, replied: Boolean(accessToken && phoneNumberId) } })
        handled += 1
      }
    }
  }

  await q(`update bots set updated_at = now() where workspace_id = $1 and channel = $2`, [workspaceId, bot.channel]).catch(() => undefined)
  return json({ ok: true, handled })
}
