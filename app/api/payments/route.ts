import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { hasDb, one, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { PLANS, planFor } from '@/lib/plans'
import { isVerified, verifyFirstMessage } from '@/lib/verified'
import { notify } from '@/lib/notify'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!hasDb()) return notConfigured()

  const items = await q(
    `select id, plan, amount_paise, utr, status, note, created_at, reviewed_at
       from payments where workspace_id = $1 order by created_at desc limit 20`,
    [session.workspaceId],
  )
  return json({ items, plans: PLANS, current: session.workspaceId })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (session.role === 'member') return fail(403, 'forbidden', 'Only an owner or admin can submit a payment.')
  if (!(await isVerified(session.userId))) return fail(403, 'verify_first', verifyFirstMessage)
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { plan?: string; utr?: string; note?: string }
  const isTrialTest = body.plan === 'trial_test'
  const plan = PLANS.find((item) => item.id === body.plan)
  if (!isTrialTest && (!plan || plan.id === 'trial')) {
    return fail(422, 'bad_plan', 'Pick a paid plan or the ₹1 UPI test option.')
  }

  // The test payment is deliberately a separate ledger value and can never activate a subscription.
  const paymentPlan = isTrialTest ? 'trial_test' : plan!.id
  const amountPaise = isTrialTest ? 100 : plan!.pricePaise
  const utr = (body.utr ?? '').trim()
  if (!/^\d{12}$/.test(utr)) return fail(422, 'bad_utr', 'A UPI reference is twelve digits. Check the app you paid from.')

  const duplicate = await q(
    `select id from payments where workspace_id = $1 and lower(utr) = lower($2)`,
    [session.workspaceId, utr],
  )
  if (duplicate.length > 0) return fail(409, 'utr_used', 'That reference has already been submitted.')

  try {
    await q(
      `insert into payments (workspace_id, plan, amount_paise, utr, note, submitted_by) values ($1,$2,$3,$4,$5,$6)`,
      [session.workspaceId, paymentPlan, amountPaise, utr, (body.note ?? '').slice(0, 200), session.userId],
    )
  } catch {
    return fail(409, 'utr_used', 'That reference has already been submitted.')
  }

  await audit({
    workspaceId: session.workspaceId,
    actor: session.email,
    action: 'payment.submitted',
    target: utr,
    ip: clientIp(req),
    detail: { plan: paymentPlan, amountPaise },
  })

  const payPrefs = await one<{ prefs: Record<string, boolean> }>(
    `select prefs from workspaces where id = $1`,
    [session.workspaceId],
  ).catch(() => null)
  if (payPrefs?.prefs?.notifyPayment !== false) {
    await notify(session.workspaceId, {
      title: `Payment submitted: ${isTrialTest ? '₹1 UPI test' : plan!.name}`,
      body: `Reference ${utr} is waiting to be checked.`,
      href: '/billing',
      kind: 'money',
    }).catch(() => undefined)
  }

  return json({
    ok: true,
    note: isTrialTest
      ? '₹1 test payment submitted for verification. This does not upgrade your plan.'
      : 'Submitted. We check the reference and switch the plan on within a working day.',
  }, { status: 201 })
}
