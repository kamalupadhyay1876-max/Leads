import { one, q } from './db'
import { resolveCredential } from './settings'
import { withRetry } from './safe'
import { matches, render as renderTemplate, validateGraph, type Condition as ConditionType } from './workflow-logic'

export { matches, validateGraph }

/**
 * A small orchestration engine: trigger, conditions, actions, and a run log you can read.
 *
 * Deliberately not a visual node canvas. What people actually build on n8n in a small business is
 * "when a lead arrives, if it is worth more than X, message them on WhatsApp, then tell the owner" —
 * three steps with a condition. That is what this runs, and it says exactly what happened in each run.
 */
export type Trigger =
  | { kind: 'lead.created' }
  | { kind: 'lead.stage_changed'; to?: string }
  | { kind: 'lead.idle'; days: number }
  | { kind: 'message.received' }

export type Condition = { field: 'value' | 'source' | 'stage' | 'name' | 'phone' | 'email'; op: 'eq' | 'neq' | 'gt' | 'lt' | 'contains' | 'exists'; value?: string | number }

export type Action =
  | { kind: 'whatsapp.send'; template: string }
  | { kind: 'email.send'; subject: string; body: string }
  | { kind: 'webhook.call'; url: string }
  | { kind: 'lead.assign'; email: string }
  | { kind: 'lead.stage'; stage: string }
  | { kind: 'call.place'; script: string }
  | { kind: 'notify.owner'; message: string }
  | { kind: 'slack.notify'; message: string }
  | { kind: 'telegram.send'; message: string }
  | { kind: 'payment.link'; amount: number; note?: string }
  | { kind: 'ai.complete'; prompt: string; saveTo?: 'notes' }
  | { kind: 'notify.app'; message: string }

export type Graph = { trigger: Trigger; conditions: Condition[]; actions: Action[] }

export type Event = { kind: Trigger['kind']; leadId?: string; stage?: string; message?: string; payload?: Record<string, unknown> }

type Lead = { id: string; name: string | null; phone: string | null; email: string | null; source: string | null; stage: string | null; value: number | string | null; notes: string | null }

const render = (template: string, lead: Lead) => renderTemplate(template, lead)

async function runAction(workspaceId: string, lead: Lead, action: Action, log: Record<string, unknown>[]) {  switch (action.kind) {
    case 'lead.stage': {
      await q(`update leads set stage = $1, updated_at = now() where id = $2 and workspace_id = $3`, [action.stage, lead.id, workspaceId])
      log.push({ action: 'lead.stage', stage: action.stage, ok: true })
      return
    }
    case 'lead.assign': {
      const user = await one<{ id: string }>(
        `select u.id from users u join memberships m on m.user_id = u.id where m.workspace_id = $1 and lower(u.email) = lower($2)`,
        [workspaceId, action.email],
      )
      if (!user) { log.push({ action: 'lead.assign', ok: false, error: 'No teammate with that email.' }); return }
      await q(`update leads set assigned_to = $1, updated_at = now() where id = $2 and workspace_id = $3`, [user.id, lead.id, workspaceId])
      log.push({ action: 'lead.assign', ok: true, to: action.email })
      return
    }
    case 'webhook.call': {
      if (!/^https:\/\//i.test(action.url)) {
        log.push({ action: 'webhook.call', ok: false, error: 'No endpoint set. Edit the automation and paste your URL.' })
        return
      }
      // example.com is documentation, not a destination
      if (/example\.(com|org|net)/i.test(action.url)) {
        log.push({ action: 'webhook.call', ok: false, error: 'That is the example URL from the docs. Replace it with your own endpoint.' })
        return
      }
      const response = await withRetry('webhook.call', async () => {
        const attempt = await fetch(action.url, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ lead, workspace: workspaceId }),
        })
        if (attempt.status >= 500) throw new Error(`upstream ${attempt.status}`)
        return attempt
      }).catch(() => null)
      log.push({ action: 'webhook.call', ok: Boolean(response?.ok), status: response?.status ?? 0 })
      return
    }
    case 'email.send': {
      const { sendMail } = await import('./mailer')
      if (!lead.email) { log.push({ action: 'email.send', ok: false, error: 'Lead has no email.' }); return }
      const sent = await sendMail({ to: lead.email, subject: render(action.subject, lead), text: render(action.body, lead) })
      log.push({ action: 'email.send', ok: sent.ok, via: sent.via, error: sent.error })
      return
    }
    case 'whatsapp.send': {
      // outbound WhatsApp needs a phone number id and a token; both come from the vault
      const token = await resolveCredential(workspaceId, 'META_ACCESS_TOKEN').catch(() => null)
      const phoneId = await resolveCredential(workspaceId, 'WHATSAPP_PHONE_NUMBER_ID').catch(() => null)
      if (!token || !phoneId) { log.push({ action: 'whatsapp.send', ok: false, error: 'Add META_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Settings.' }); return }
      if (!lead.phone) { log.push({ action: 'whatsapp.send', ok: false, error: 'Lead has no phone.' }); return }
      const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: lead.phone, type: 'text', text: { body: render(action.template, lead) } }),
      }).catch(() => null)
      log.push({ action: 'whatsapp.send', ok: Boolean(response?.ok), status: response?.status ?? 0 })
      return
    }
    case 'call.place': {
      const { placeCall } = await import('./calling')
      const result = await placeCall({ workspaceId, leadId: lead.id, to: lead.phone ?? '', script: render(action.script, lead) })
      log.push({ action: 'call.place', ok: result.ok, error: result.error, provider: result.provider })
      return
    }
    case 'notify.owner': {
      const { sendMail } = await import('./mailer')
      const owner = await one<{ email: string }>(
        `select u.email from users u join memberships m on m.user_id = u.id where m.workspace_id = $1 and m.role = 'owner' order by m.created_at limit 1`,
        [workspaceId],
      )
      if (!owner) { log.push({ action: 'notify.owner', ok: false, error: 'No owner on this workspace.' }); return }
      const sent = await sendMail({ to: owner.email, subject: `Lead: ${lead.name ?? 'new'}`, text: render(action.message, lead) })
      log.push({ action: 'notify.owner', ok: sent.ok })
      return
    }
    case 'slack.notify': {
      const url = await resolveCredential(workspaceId, 'SLACK_WEBHOOK_URL').catch(() => null)
      if (!url) { log.push({ action: 'slack.notify', ok: false, error: 'Add SLACK_WEBHOOK_URL in Settings.' }); return }
      const response = await withRetry('slack.notify', async () => {
        const attempt = await fetch(url, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: render(action.message, lead) }),
        })
        if (attempt.status >= 500) throw new Error(`slack ${attempt.status}`)
        return attempt
      }).catch(() => null)
      log.push({ action: 'slack.notify', ok: Boolean(response?.ok), status: response?.status ?? 0 })
      return
    }
    case 'telegram.send': {
      const [token, chat] = await Promise.all([
        resolveCredential(workspaceId, 'TELEGRAM_BOT_TOKEN').catch(() => null),
        resolveCredential(workspaceId, 'TELEGRAM_CHAT_ID').catch(() => null),
      ])
      if (!token || !chat) { log.push({ action: 'telegram.send', ok: false, error: 'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.' }); return }
      const response = await withRetry('telegram.send', async () => {
        const attempt = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: chat, text: render(action.message, lead), disable_web_page_preview: true }),
        })
        if (attempt.status >= 500) throw new Error(`telegram ${attempt.status}`)
        return attempt
      }).catch(() => null)
      log.push({ action: 'telegram.send', ok: Boolean(response?.ok), status: response?.status ?? 0 })
      return
    }
    case 'payment.link': {
      // Razorpay payment links: the customer pays, you get a URL that works without a checkout page
      const [keyId, keySecret] = await Promise.all([
        resolveCredential(workspaceId, 'RAZORPAY_KEY_ID').catch(() => null),
        resolveCredential(workspaceId, 'RAZORPAY_KEY_SECRET').catch(() => null),
      ])
      if (!keyId || !keySecret) { log.push({ action: 'payment.link', ok: false, error: 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.' }); return }
      const amount = Math.max(100, Math.round(Number(action.amount || lead.value || 0) * 100))
      const response = await fetch('https://api.razorpay.com/v1/payment_links', {
        method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64'), 'content-type': 'application/json' },
        body: JSON.stringify({
          amount, currency: 'INR',
          description: render(action.note ?? `Advance for ${lead.name ?? 'enquiry'}`, lead),
          customer: { name: lead.name ?? undefined, contact: lead.phone ?? undefined, email: lead.email ?? undefined },
          notify: { sms: true, email: Boolean(lead.email) },
          reminder_enable: true,
        }),
      }).catch(() => null)
      const payload = response ? (await response.json().catch(() => ({}))) as { short_url?: string } : {}
      log.push({ action: 'payment.link', ok: Boolean(response?.ok), url: payload.short_url ?? null, status: response?.status ?? 0 })
      return
    }
    case 'ai.complete': {
      // one completion, used to summarise a conversation or draft a follow-up into the notes
      const [key, model] = await Promise.all([
        resolveCredential(workspaceId, 'OPENAI_API_KEY').catch(() => null),
        resolveCredential(workspaceId, 'OPENAI_MODEL').catch(() => null),
      ])
      if (!key) { log.push({ action: 'ai.complete', ok: false, error: 'Add OPENAI_API_KEY in Settings.' }); return }
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You write short, plain, useful business notes. No filler, no emoji, no sales language.' },
            { role: 'user', content: render(action.prompt, lead) },
          ],
          max_tokens: 300,
        }),
      }).catch(() => null)
      const payload = response ? (await response.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[] } : {}
      const text = payload.choices?.[0]?.message?.content?.trim()
      if (text && action.saveTo === 'notes') {
        const notes = `${lead.notes ?? ''}
${text}`.trim().slice(-1800)
        await q(`update leads set notes = $1, updated_at = now() where id = $2 and workspace_id = $3`, [notes, lead.id, workspaceId])
      }
      log.push({ action: 'ai.complete', ok: Boolean(text), chars: text?.length ?? 0 })
      return
    }
    case 'notify.app': {
      const { notify } = await import('./notify')
      await notify(workspaceId, { title: render(action.message, lead), body: `${lead.name ?? 'Lead'} · ${lead.phone ?? ''}`.trim(), href: `/app/leads/${lead.id}`, kind: 'lead' })
      log.push({ action: 'notify.app', ok: true })
      return
    }
    default:
      log.push({ action: 'unknown', ok: false })
  }
}

/**
 * The single entry point. Called after a lead is created or moved, and by the idle sweep.
 * A workflow that throws does not stop the others: each run is its own row with its own error.
 */
export async function emit(workspaceId: string, event: Event): Promise<number> {
  const workflows = await q<{ id: string; name: string; graph: Graph }>(
    `select id, name, graph from workflows
      where workspace_id = $1 and enabled and graph->'trigger'->>'kind' = $2`,
    [workspaceId, event.kind],
  )
  if (workflows.length === 0) return 0

  const lead = event.leadId
    ? await one<Lead>(`select id, name, phone, email, source, stage, value, notes from leads where id = $1 and workspace_id = $2`, [event.leadId, workspaceId])
    : null
  if (!lead) return 0

  let ran = 0
  for (const workflow of workflows) {
    const graph = workflow.graph
    if (!validateGraph(graph).ok) continue

    // stage filters on the trigger itself, before any condition is evaluated
    if (graph.trigger.kind === 'lead.stage_changed' && graph.trigger.to && graph.trigger.to !== event.stage) continue
    if (!matches(lead, graph.conditions ?? [])) continue

    const run = await one<{ id: string }>(
      `insert into workflow_runs (workflow_id, workspace_id, lead_id, event) values ($1,$2,$3,$4) returning id`,
      [workflow.id, workspaceId, lead.id, JSON.stringify(event)],
    )
    const log: Record<string, unknown>[] = []
    let status = 'ok'
    try {
      for (const action of graph.actions) await runAction(workspaceId, lead, action, log)
    } catch (problem) {
      status = 'failed'
      log.push({ action: 'run', ok: false, error: String(problem).slice(0, 200) })
    }
    await q(
      `update workflow_runs set status = $1, log = $2, error = $3, finished_at = now() where id = $4`,
      [status, JSON.stringify(log), status === 'failed' ? String(log.at(-1)?.error ?? '') : null, run?.id],
    )
    ran += 1
  }
  return ran
}
