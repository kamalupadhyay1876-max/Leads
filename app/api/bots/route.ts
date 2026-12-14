import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { BOT_TEMPLATES, templateFor } from '@/lib/bot-templates'
import { planFor } from '@/lib/plans'
import { resolveCredential } from '@/lib/settings'
import { subscribeHelp, subscribeWebhook } from '@/lib/meta-provision'
import { isVerified, verifyFirstMessage } from '@/lib/verified'
import { getEntitlement, upgradeHint } from '@/lib/entitlements'
import { limit } from '@/lib/ratelimit'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()


  const workspace = await one<{ plan: string }>(`select plan from workspaces where id = $1`, [session.workspaceId])
  const bots = await q(`select id, channel, template, status, last_error, created_at from bots where workspace_id = $1 order by channel`, [session.workspaceId])
  return json({ bots, templates: BOT_TEMPLATES, plan: planFor(workspace?.plan), allowance: planFor(workspace?.plan).bots })
}

/**
 * Provisioning: the workspace picks a template, and the bot is attached to its own Meta app.
 * The app never invents credentials — it uses what the workspace pasted into Settings.
 */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can set up a bot.')
  const gate = await limit(`bot-provision:${session.workspaceId}`, 5, 15 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many bot provisioning attempts. Try again later.')
  if (!(await isVerified(session.userId))) return fail(403, 'verify_first', verifyFirstMessage)
  if (!hasDb()) return notConfigured()
  // paid gate, enforced here and not in the UI: hiding a button is a suggestion
  const entitlement = await getEntitlement(session.workspaceId)
  if (!entitlement.features.bots) {
    return fail(402, 'payment_required', `bots needs an active plan. ${upgradeHint}`)
  }

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { channel?: string; template?: string }
  const template = templateFor(body.template ?? '')
  if (!template) return fail(422, 'unknown_template', 'Pick one of the templates.')
  if (template.channel !== body.channel) return fail(422, 'channel_mismatch', `That template is for ${template.channel}.`)

  const workspace = await one<{ plan: string }>(`select plan from workspaces where id = $1`, [session.workspaceId])
  const allowance = planFor(workspace?.plan).bots
  const existing = await q(`select channel from bots where workspace_id = $1`, [session.workspaceId])
  if (existing.length >= allowance) {
    return fail(409, 'plan_limit', allowance === 0
      ? 'The trial does not include a bot. Upgrade to Starter for one channel.'
      : `Your plan covers ${allowance} bot${allowance === 1 ? '' : 's'}. Upgrade for more.`)
  }

  // the credentials this channel needs, checked against the encrypted vault first
  const required = template.channel === 'whatsapp'
    ? ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN']
    : ['META_APP_ID', 'META_APP_SECRET']
  const resolved = await Promise.all(required.map((key) => resolveCredential(session.workspaceId, key).catch(() => null)))
  const missing = required.filter((_, index) => !resolved[index])

  // "ready" has to mean something. With credentials present we ask Meta whether they are valid.
  let status = 'needs_credentials'
  let lastError: string | null = missing.length ? `Missing ${missing.join(', ')}` : null
  if (missing.length === 0) {
    const appId = await resolveCredential(session.workspaceId, 'META_APP_ID').catch(() => null)
    const appSecret = await resolveCredential(session.workspaceId, 'META_APP_SECRET').catch(() => null)
    const probe = appId && appSecret
      ? await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(appId)}?fields=id,name`, {
          headers: { Accept: 'application/json', Authorization: `Bearer ${appId}|${appSecret}` },
          signal: AbortSignal.timeout(8_000),
          redirect: 'error',
        }).then((r) => r.ok).catch(() => false)
      : false
    status = probe ? 'credentials_valid' : 'credentials_unverified'
    lastError = probe ? null : 'Could not verify these with Meta yet — check the app id and secret.'

    // the step everyone forgets: tell Meta where to send the messages
    if (probe) {
      const appId = (await resolveCredential(session.workspaceId, 'META_APP_ID').catch(() => null)) ?? ''
      const appSecret = (await resolveCredential(session.workspaceId, 'META_APP_SECRET').catch(() => null)) ?? ''
      const verifyToken = (await resolveCredential(session.workspaceId, 'WHATSAPP_VERIFY_TOKEN').catch(() => null)) ?? ''
      const base = process.env.APP_URL ?? ''
      const callbackUrl = `${base}/api/bots/webhook/${session.workspaceId}`

      if (!base.startsWith('https://')) {
        status = 'credentials_valid'
        lastError = 'Set APP_URL to your public https address and run this again to subscribe the webhook.'
      } else if (template.channel === 'whatsapp' && !verifyToken) {
        status = 'needs_credentials'
        lastError = 'Add WHATSAPP_VERIFY_TOKEN under Settings → Credentials.'
      } else {
        const subscribed = await subscribeWebhook({ appId, appSecret, channel: template.channel, callbackUrl, verifyToken })
        status = subscribed.ok ? 'live' : 'credentials_valid'
        lastError = subscribed.ok ? null : `${subscribeHelp} Meta said: ${subscribed.error ?? 'unknown'}`
      }
    }
  }
  await q(
    `insert into bots (workspace_id, channel, template, status, last_error)
     values ($1,$2,$3,$4,$5)
     on conflict (workspace_id, channel) do update set template = excluded.template, status = excluded.status, last_error = excluded.last_error, updated_at = now()`,
    [session.workspaceId, template.channel, template.id, status, lastError],
  )
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'bot.provisioned', target: template.channel, ip: clientIp(req), detail: { template: template.id, status } })

  return json({
    ok: true,
    status,
    missing,
    note: status === 'live'
      ? 'Live. Meta is sending this channel\'s messages to your workspace, and every reply lands in the inbox.'
      : status === 'credentials_valid'
      ? 'Meta accepted these credentials. Point the WhatsApp webhook at the URL below and send a test message.'
      : status === 'credentials_unverified'
        ? 'Saved, but Meta did not confirm them yet. Check the app id and secret, then run this again.'
        : `Add ${missing.join(', ')} under Settings → Credentials and it will come up on its own.`,
  }, { status: 201 })
}
