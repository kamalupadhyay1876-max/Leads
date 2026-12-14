import { one, q } from './db'
import { resolveCredential } from './settings'

/**
 * Outbound calling, through whichever provider the workspace has credentials for.
 *
 * Three shapes, because Indian businesses end up on different stacks:
 *   exotel  — Indian numbers, the usual choice for a call centre
 *   twilio  — anywhere else
 *   vapi    — an AI voice agent that runs the script itself
 *
 * With no credentials the call is recorded as `blocked` with the reason, rather than silently dropped.
 */
export type CallInput = { workspaceId: string; leadId: string | null; to: string; script: string }
export type CallResult = { ok: boolean; provider: string; error?: string }

const normalise = (number: string) => {
  const digits = (number ?? '').replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) return digits
  if (digits.length === 10) return `+91${digits}`
  return digits
}

export async function placeCall(input: CallInput): Promise<CallResult> {
  const to = normalise(input.to)
  if (!/^\+\d{8,15}$/.test(to)) {
    await q(`insert into calls (workspace_id, lead_id, provider, to_number, script, status, last_error) values ($1,$2,'none',$3,$4,'blocked','Invalid number')`,
      [input.workspaceId, input.leadId, to, input.script.slice(0, 500)])
    return { ok: false, provider: 'none', error: 'That number is not valid.' }
  }

  const get = (key: string) => resolveCredential(input.workspaceId, key).catch(() => null)
  const [exotelSid, exotelToken, exotelCaller, exotelFlow, twilioSid, twilioToken, twilioFrom, vapiKey, vapiPhone] = await Promise.all([
    get('EXOTEL_SID'), get('EXOTEL_TOKEN'), get('EXOTEL_CALLER_ID'), get('EXOTEL_FLOW_URL'),
    get('TWILIO_ACCOUNT_SID'), get('TWILIO_AUTH_TOKEN'), get('TWILIO_FROM'),
    get('VAPI_API_KEY'), get('VAPI_PHONE_NUMBER_ID'),
  ])

  const record = async (provider: string, status: string, providerRef: string | null, error: string | null) => {
    await q(
      `insert into calls (workspace_id, lead_id, provider, to_number, script, status, provider_ref, last_error)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [input.workspaceId, input.leadId, provider, to, input.script.slice(0, 500), status, providerRef, error],
    )
  }

  try {
    if (exotelSid && exotelToken && exotelCaller && exotelFlow) {
      const body = new URLSearchParams({ From: to, CallerId: exotelCaller, Url: exotelFlow, CallType: 'trans' })
      const response = await fetch(`https://api.exotel.com/v1/Accounts/${exotelSid}/Calls/connect.json`, {
        method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(`${exotelSid}:${exotelToken}`).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
      const payload = (await response.json().catch(() => ({}))) as { Call?: { Sid?: string } }
      if (!response.ok) { await record('exotel', 'failed', null, `Exotel ${response.status}`); return { ok: false, provider: 'exotel', error: `Exotel answered ${response.status}` } }
      await record('exotel', 'queued', payload.Call?.Sid ?? null, null)
      return { ok: true, provider: 'exotel' }
    }

    if (twilioSid && twilioToken && twilioFrom) {
      const body = new URLSearchParams({ To: to, From: twilioFrom, Twiml: `<Response><Say>${input.script.replace(/[<>&]/g, ' ').slice(0, 400)}</Say></Response>` })
      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Calls.json`, {
        method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
        body,
      })
      const payload = (await response.json().catch(() => ({}))) as { sid?: string }
      if (!response.ok) { await record('twilio', 'failed', null, `Twilio ${response.status}`); return { ok: false, provider: 'twilio', error: `Twilio answered ${response.status}` } }
      await record('twilio', 'queued', payload.sid ?? null, null)
      return { ok: true, provider: 'twilio' }
    }

    if (vapiKey && vapiPhone) {
      const response = await fetch('https://api.vapi.ai/call', {
        method: 'POST',
        headers: { Authorization: `Bearer ${vapiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ phoneNumberId: vapiPhone, customer: { number: to }, assistantFirstMessage: input.script.slice(0, 500) }),
      })
      const payload = (await response.json().catch(() => ({}))) as { id?: string }
      if (!response.ok) { await record('vapi', 'failed', null, `Vapi ${response.status}`); return { ok: false, provider: 'vapi', error: `Vapi answered ${response.status}` } }
      await record('vapi', 'queued', payload.id ?? null, null)
      return { ok: true, provider: 'vapi' }
    }

    await record('none', 'blocked', null, 'No calling provider configured')
    return { ok: false, provider: 'none', error: 'Add Exotel, Twilio or Vapi credentials in Settings first.' }
  } catch (problem) {
    await record('unknown', 'failed', null, String(problem).slice(0, 180))
    return { ok: false, provider: 'unknown', error: String(problem).slice(0, 180) }
  }
}

/** Idle leads: the sweep that makes `lead.idle` real. */
export async function idleLeads(workspaceId: string, days: number) {
  return q<{ id: string }>(
    `select id from leads
      where workspace_id = $1 and updated_at < now() - ($2 || ' days')::interval
        and stage not in ('won','lost')
      order by updated_at asc limit 200`,
    [workspaceId, String(Math.max(1, Math.min(90, days)))],
  )
}
