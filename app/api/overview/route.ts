import { getSession } from '@/lib/auth'
import { hasDb, one, q } from '@/lib/db'
import { fail, json, notConfigured } from '@/lib/http'
import { leadQuota } from '@/lib/limits'
import { planFor } from '@/lib/plans'
import { getEntitlement } from '@/lib/entitlements'

export const dynamic = 'force-dynamic'

/**
 * One request for the whole control room. The point is not the numbers — it is that every row can
 * be acted on from here, so nobody has to hunt through eight pages to find out what needs them.
 */
export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const workspaceId = session.workspaceId

  const zone = (await one<{ timezone: string }>(`select timezone from workspaces where id = $1`, [workspaceId]).catch(() => null))?.timezone ?? 'Asia/Kolkata'

  const counts = await one<{
    today: string; yesterday: string; week: string; lastweek: string
    won_month: string; waiting: string; pipeline: string; total: string
  }>(
    `select
       (select count(*) from leads where workspace_id = $1 and (created_at at time zone $2)::date = (now() at time zone $2)::date)::text as today,
       (select count(*) from leads where workspace_id = $1 and (created_at at time zone $2)::date = ((now() at time zone $2) - interval '1 day')::date)::text as yesterday,
       (select count(*) from leads where workspace_id = $1 and created_at >= now() - interval '7 days')::text as week,
       (select count(*) from leads where workspace_id = $1 and created_at >= now() - interval '14 days' and created_at < now() - interval '7 days')::text as lastweek,
       (select count(*) from leads where workspace_id = $1 and stage = 'won' and (updated_at at time zone $2) >= date_trunc('month', now() at time zone $2))::text as won_month,
       (select count(*) from leads where workspace_id = $1 and stage = 'new' and created_at < now() - interval '24 hours')::text as waiting,
       (select coalesce(sum(value), 0) from leads where workspace_id = $1 and stage not in ('won','lost'))::text as pipeline,
       (select count(*) from leads where workspace_id = $1)::text as total`,
    [workspaceId, zone],
  )

  const recent = await q(
    `select id, name, phone, email, source, stage, value, created_at from leads
      where workspace_id = $1 order by created_at desc limit 5`,
    [workspaceId],
  )

  const [user, workspace, creds, bot, pending, quota] = await Promise.all([
    one<{ email_verified_at: string | null }>(`select email_verified_at from users where id = $1`, [session.userId]),
    one<{ plan: string }>(`select plan from workspaces where id = $1`, [workspaceId]),
    q<{ key: string }>(`select key from app_settings where workspace_id = $1`, [workspaceId]),
    one<{ status: string; channel: string }>(`select status, channel from bots where workspace_id = $1 order by updated_at desc limit 1`, [workspaceId]),
    one<{ n: string }>(`select count(*)::text as n from payments where workspace_id = $1 and status = 'submitted'`, [workspaceId]),
    leadQuota(workspaceId).catch(() => null),
  ])

  const plan = planFor(workspace?.plan)
  const has = (key: string) => creds.some((row) => row.key === key) || Boolean(process.env[key])

  // what needs a person, in the order it costs money if ignored
  const attention: { id: string; title: string; body: string; href: string; cta: string; tone: 'warn' | 'info' }[] = []
  if (!user?.email_verified_at) {
    attention.push({ id: 'verify', title: 'Confirm your email address', body: 'Invites, payments and bots stay locked until you do.', href: '/verify', cta: 'Confirm', tone: 'warn' })
  }
  if (Number(counts?.waiting ?? 0) > 0) {
    attention.push({ id: 'waiting', title: `${counts?.waiting} lead${Number(counts?.waiting) === 1 ? '' : 's'} waiting over a day`, body: 'A lead answered late is a lead answered by someone else.', href: '/app/leads?filter=new', cta: 'Open inbox', tone: 'warn' })
  }
  if (!has('META_APP_ID') || !has('META_APP_SECRET')) {
    attention.push({ id: 'creds', title: 'No WhatsApp or Instagram credentials yet', body: 'The bot and half the automations need them. Two fields.', href: '/app/settings', cta: 'Add', tone: 'info' })
  }
  if (bot && bot.status !== 'live') {
    attention.push({ id: 'bot', title: `Bot is ${bot.status.replace(/_/g, ' ')}`, body: 'One run finishes it: Meta is told where to send messages.', href: '/bots', cta: 'Finish', tone: 'info' })
  }
  if (quota && quota.limit > 0 && quota.used / quota.limit >= 0.8) {
    attention.push({ id: 'quota', title: `${quota.used} of ${quota.limit} leads used this month`, body: 'Intake stops at the limit. Nothing is lost, but new leads are refused.', href: '/billing', cta: 'Upgrade', tone: 'warn' })
  }
  if (Number(pending?.n ?? 0) > 0) {
    attention.push({ id: 'payment', title: 'A payment is waiting to be checked', body: 'The plan switches on once the reference is verified.', href: '/billing', cta: 'See', tone: 'info' })
  }

  const setup = [
    { id: 'account', label: 'Workspace', done: true },
    { id: 'email', label: 'Email confirmed', done: Boolean(user?.email_verified_at) },
    { id: 'creds', label: 'Credentials', done: has('META_APP_ID') && has('META_APP_SECRET') },
    { id: 'bot', label: 'Bot live', done: bot?.status === 'live' },
    { id: 'lead', label: 'First lead', done: Number(counts?.total ?? 0) > 0 },
  ]

  const entitlement = await getEntitlement(session.workspaceId).catch(() => null)

  return json({
    entitlement,
    counts: {
      today: Number(counts?.today ?? 0), yesterday: Number(counts?.yesterday ?? 0),
      week: Number(counts?.week ?? 0), lastweek: Number(counts?.lastweek ?? 0),
      wonMonth: Number(counts?.won_month ?? 0), waiting: Number(counts?.waiting ?? 0),
      pipeline: Number(counts?.pipeline ?? 0), total: Number(counts?.total ?? 0),
    },
    recent,
    attention,
    setup,
    plan: { id: plan.id, name: plan.name, seats: plan.seats, leads: plan.leadsPerMonth, used: quota?.used ?? 0 },
    bot: bot ?? null,
  })
}
