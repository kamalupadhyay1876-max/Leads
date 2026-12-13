import { getPlatformAdmin } from '@/lib/platform-admin'
import { one, q, tx } from '@/lib/db'
import { clientIp, fail, guard, json } from '@/lib/http'

export const dynamic = 'force-dynamic'
const PLAN_PRICES: Record<string, number> = { free: 0, starter: 49900, growth: 149900, business: 399900 }

export async function GET() {
  const admin = await getPlatformAdmin()
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const [summary, workspaces, payments, settings] = await Promise.all([
    one('select (select count(*) from workspaces)::text as businesses, (select count(*) from workspaces where status = \'active\')::text as active, (select count(*) from workspaces where status = \'suspended\')::text as suspended, (select count(*) from payment_requests where status = \'pending\')::text as pending_payments'),
    q('select w.id,w.name,w.slug,w.status,w.created_at,u.email as owner_email,coalesce(s.plan_code,w.plan,\'free\') as plan,coalesce(s.status,\'active\') as subscription_status from workspaces w left join memberships m on m.workspace_id=w.id and m.role=\'owner\' left join users u on u.id=m.user_id left join subscriptions s on s.workspace_id=w.id order by w.created_at desc limit 200'),
    q('select p.id,p.workspace_id,w.name as workspace_name,p.plan_code,p.amount_paise,p.upi_reference,p.payer_name,p.status,p.created_at from payment_requests p join workspaces w on w.id=p.workspace_id order by p.created_at desc limit 100'),
    one('select upi_id,payee_name,instructions,updated_at from platform_billing_settings where id=true'),
  ])
  return json({ admin: { role: admin.role }, summary, workspaces, payments, settings })
}

export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const admin = await getPlatformAdmin()
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Only a Super Admin can change platform state.')
  const body = await req.json().catch(() => null) as { action?: string; workspaceId?: string; status?: string; reason?: string; upiId?: string; payeeName?: string; instructions?: string; planCode?: string; subscriptionStatus?: string } | null
  if (body?.action === 'billing_settings') {
    const upiId = body.upiId?.trim() ?? ''
    const payeeName = body.payeeName?.trim() ?? ''
    const instructions = body.instructions?.trim().slice(0,1000) ?? ''
    if (upiId.length > 120 || payeeName.length > 120 || !instructions) return fail(422,'invalid_billing_settings','Provide valid UPI ID, payee name and instructions.')
    await q('update platform_billing_settings set upi_id=$1,payee_name=$2,instructions=$3,updated_at=now() where id=true',[upiId || null,payeeName || null,instructions])
    await q('insert into platform_audit_log(actor_user_id,action,target_type,detail) values($1,\'billing.settings_updated\',\'platform_billing\',$2)',[admin.userId,JSON.stringify({upiConfigured:Boolean(upiId),payeeConfigured:Boolean(payeeName),ip:clientIp(req)})])
    return json({ok:true})
  }
  if (body?.action === 'subscription_plan') {
    const planCode = body.planCode
    const subscriptionStatus = body.subscriptionStatus ?? 'active'
    const reason = body.reason?.trim() ?? ''
    if (!body.workspaceId || typeof planCode !== 'string' || !Object.prototype.hasOwnProperty.call(PLAN_PRICES, planCode) || !['trialing','active','past_due','pending','cancelled','suspended'].includes(subscriptionStatus) || reason.length < 5) {
      return fail(422, 'invalid_subscription_change', 'Choose a valid plan, subscription status and a reason of at least 5 characters.')
    }
    const updated = await tx(async client => {
      const workspace = await client.query('select id from workspaces where id=$1 for update', [body.workspaceId])
      if (!workspace.rows.length) return false
      await client.query(
        `insert into subscriptions(workspace_id,plan_code,status,amount_paise,billing_cycle,current_period_start,current_period_end)
         values($1,$2,$3,$4,'monthly',now(),case when $2='free' then null else now()+interval '1 month' end)
         on conflict(workspace_id) do update set plan_code=excluded.plan_code,status=excluded.status,
           amount_paise=excluded.amount_paise,current_period_start=now(),current_period_end=excluded.current_period_end,updated_at=now()`,
        [body.workspaceId, planCode, subscriptionStatus, PLAN_PRICES[planCode]],
      )
      await client.query(
        "insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,'subscription.plan_changed','workspace',$2,$3)",
        [admin.userId, body.workspaceId, JSON.stringify({ planCode, subscriptionStatus, reason, ip: clientIp(req) })],
      )
      return true
    })
    if (!updated) return fail(404, 'workspace_not_found', 'Workspace not found.')
    return json({ ok: true })
  }
  if (!body || body.action !== 'workspace_status' || !body.workspaceId || !['active','suspended','closed'].includes(body.status ?? '')) return fail(422, 'invalid_action', 'Provide workspaceId and a valid workspace status.')
  if ((body.reason?.trim().length ?? 0) < 5) return fail(422, 'reason_required', 'Provide a clear reason of at least 5 characters for workspace status changes.')
  const row = await one('update workspaces set status=$2,suspended_at=case when $2=\'suspended\' then now() else null end,suspended_reason=case when $2=\'suspended\' then left(coalesce($3,\'\'),500) else null end where id=$1 returning id', [body.workspaceId, body.status, body.reason ?? ''])
  if (!row) return fail(404, 'workspace_not_found', 'Workspace not found.')
  await q('insert into platform_audit_log (actor_user_id,action,target_type,target_id,detail) values ($1,\'workspace.status_changed\',\'workspace\',$2,$3)', [admin.userId, body.workspaceId, JSON.stringify({ status: body.status, reason: body.reason ?? '', ip: clientIp(req) })])
  return json({ ok: true })
}
