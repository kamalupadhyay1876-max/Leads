import { audit } from '@/lib/audit'
import { hasDb, q } from '@/lib/db'
import { clientIp, fail, guard, json, notConfigured, readJsonObject } from '@/lib/http'
import { requirePlatformAdmin } from '@/lib/platform'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { response } = await requirePlatformAdmin()
  if (response) return response
  if (!hasDb()) return notConfigured()

  const items = await q(
    `select p.id, p.plan, p.amount_paise, p.utr, p.status, p.note, p.created_at,
            w.name as business, w.id as workspace_id
       from payments p join workspaces w on w.id = p.workspace_id
      order by case when p.status = 'submitted' then 0 else 1 end, p.created_at desc limit 60`)
  return json({ items })
}

/** Approving a payment is what actually switches the plan on. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const { session, response } = await requirePlatformAdmin()
  if (response) return response
  if (!hasDb()) return notConfigured()

  const parsedBody = await readJsonObject(req)
  if (!parsedBody.ok) return parsedBody.response
  const body = parsedBody.data as { paymentId?: string; action?: string }
  if (!body.paymentId) return fail(422, 'missing_payment', 'Which payment?')
  if (body.action !== 'approve' && body.action !== 'reject') return fail(422, 'bad_action', 'Approve or reject.')

  const payment = (await q<{ workspace_id: string; plan: string; status: string }>(
    `select workspace_id, plan, status from payments where id = $1`, [body.paymentId]))[0]
  if (!payment) return fail(404, 'not_found', 'No such payment.')
  if (payment.status !== 'submitted') return fail(409, 'already_reviewed', 'That one has already been reviewed.')

  const approve = body.action === 'approve'
  await q(
    `update payments set status = $1, reviewed_by = $2, reviewed_at = now() where id = $3`,
    [approve ? 'approved' : 'rejected', session!.userId, body.paymentId],
  )

  // A ₹1 test entry is only a payment-pipeline check, never a subscription purchase.
  if (approve && payment.plan !== 'trial_test') {
    await q(
      `update workspaces set plan = $1,
              paid_until = greatest(coalesce(paid_until, now()), now()) + interval '30 days',
              approved_at = now()
        where id = $2`,
      [payment.plan, payment.workspace_id],
    )
  }

  await audit({ workspaceId: payment.workspace_id, actor: session!.email, action: approve ? 'payment.approved' : 'payment.rejected', target: body.paymentId, ip: clientIp(req) })
  return json({ ok: true, approved: approve, planActivated: approve && payment.plan !== 'trial_test' })
}
