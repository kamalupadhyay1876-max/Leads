import { createHmac } from 'node:crypto'
import { after } from 'next/server'
import { one, q } from '@/lib/db'
import { fail, json } from '@/lib/http'
import { timingSafeEqualStr } from '@/lib/crypto'
import { processAutomationEvent } from '@/lib/automation-runtime'

export const dynamic = 'force-dynamic'

type NormalizedMessage = {
  channel: 'whatsapp' | 'instagram'
  providerAccountId: string
  senderId: string
  externalMessageId: string
  timestamp: number
  text: string
  eventType: string
}

function signatureValid(raw: string, signature: string | null) {
  const secrets = [process.env.META_APP_SECRET,process.env.META_IG_APP_SECRET].filter((value):value is string=>Boolean(value))
  if (!secrets.length || !signature?.startsWith('sha256=')) return false
  return secrets.some(secret=>{
    const expected = 'sha256=' + createHmac('sha256', secret).update(raw, 'utf8').digest('hex')
    return timingSafeEqualStr(expected, signature)
  })
}

function normalize(payload: any): NormalizedMessage[] {
  const output: NormalizedMessage[] = []
  if (payload?.object === 'whatsapp_business_account') {
    for (const entry of Array.isArray(payload.entry) ? payload.entry : []) {
      for (const change of Array.isArray(entry.changes) ? entry.changes : []) {
        const value = change?.value
        const accountId = String(value?.metadata?.phone_number_id || '')
        if (!accountId) continue
        for (const message of Array.isArray(value?.messages) ? value.messages : []) {
          if (!message?.id || !message?.from) continue
          output.push({
            channel: 'whatsapp',
            providerAccountId: accountId,
            senderId: String(message.from),
            externalMessageId: String(message.id),
            timestamp: Number(message.timestamp || Math.floor(Date.now() / 1000)),
            text: String(message.text?.body || ''),
            eventType: String(message.type || 'message'),
          })
        }
      }
    }
  } else if (payload?.object === 'instagram') {
    for (const entry of Array.isArray(payload.entry) ? payload.entry : []) {
      const accountId = String(entry?.id || '')
      if (!accountId) continue
      for (const item of Array.isArray(entry.messaging) ? entry.messaging : []) {
        if (item?.message?.is_echo || !item?.message?.mid || !item?.sender?.id) continue
        output.push({
          channel: 'instagram',
          providerAccountId: accountId,
          senderId: String(item.sender.id),
          externalMessageId: String(item.message.mid),
          timestamp: Math.floor(Number(item.timestamp || Date.now()) / 1000),
          text: String(item.message.text || ''),
          eventType: 'message',
        })
      }
    }
  }
  return output
}

export async function GET(req: Request) {
  const url = new URL(req.url)
  const mode = url.searchParams.get('hub.mode') || url.searchParams.get('hub[mode]')
  const token = url.searchParams.get('hub.verify_token') || url.searchParams.get('hub[verify_token]')
  const challenge = url.searchParams.get('hub.challenge') || url.searchParams.get('hub[challenge]')
  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN || ''
  if (mode === 'subscribe' && expected && token && challenge && timingSafeEqualStr(token, expected)) {
    return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } })
  }
  return fail(403, 'webhook_verification_failed', 'Meta webhook verification failed.')
}

export async function POST(req: Request) {
  const raw = await req.text()
  if (raw.length > 1_000_000) return fail(413, 'payload_too_large', 'Webhook payload is too large.')
  if (!signatureValid(raw, req.headers.get('x-hub-signature-256'))) {
    return fail(401, 'invalid_signature', 'Meta webhook signature is invalid.')
  }
  let body: any
  try { body = JSON.parse(raw) } catch { return fail(400, 'invalid_json', 'Webhook payload is not valid JSON.') }
  const messages = normalize(body)
  const ids: string[] = []
  for (const item of messages) {
    const link = await one<{ workspace_id: string; bot_id: string }>(
      `select workspace_id,bot_id from automation_channel_links
        where channel=$1 and provider_account_id=$2 and status='connected' limit 1`,
      [item.channel, item.providerAccountId],
    )
    if (!link) continue
    await q(`update automation_channel_links set webhook_verified_at=coalesce(webhook_verified_at,now()),updated_at=now()
      where channel=$1 and provider_account_id=$2 and workspace_id=$3 and status='connected'`,
      [item.channel,item.providerAccountId,link.workspace_id])
    const inserted = await one<{ id: string }>(
      `insert into automation_events(workspace_id,bot_id,channel,event_type,external_event_id,payload,processing_status)
       values($1,$2,$3,$4,$5,$6::jsonb,'received')
       on conflict(workspace_id,channel,external_event_id) where external_event_id is not null do nothing
       returning id`,
      [link.workspace_id, link.bot_id, item.channel, item.eventType, item.externalMessageId, JSON.stringify({
        providerAccountId: item.providerAccountId,
        senderId: item.senderId,
        externalMessageId: item.externalMessageId,
        timestamp: item.timestamp,
        text: item.text,
      })],
    )
    if (inserted?.id) ids.push(inserted.id)
  }
  if (ids.length) after(async () => {
    await Promise.allSettled(ids.map((id) => processAutomationEvent(id)))
  })
  return json({ ok: true, accepted: ids.length })
}
