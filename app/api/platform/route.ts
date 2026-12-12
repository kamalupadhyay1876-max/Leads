import { getPlatformAdmin } from '@/lib/platform-admin'
import { one, q } from '@/lib/db'
import { clientIp, fail, guard, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const admin = await getPlatformAdmin()
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Super Admin access required.')
  const [summary, workspaces, payments, billingSettings] = await Promise.all([
    one('select (select count(*) from workspaces)::text as businesses, (select count(*) from workspaces where status = \'active\')::text as active, (select count(*) from workspaces where status = \'suspended\')::text as suspended, (select count(*) from payment_requests where status = \'pending\')::text as pending_payments'),
    q('select w.id,w.name,w.slug,w.status,w.created_at,u.email as owner_email,coalesce(s.plan_code,w.plan,\'free\') as plan,coalesce(s.status,\'active\') as subscription_status from workspaces w left join memberships m on m.workspace_id=w.id and m.role=\'owner\' left join users u on u.id=m.user_id left join subscriptions s on s.workspace_id=w.id order by w.created_at desc limit 200'),
    q('select p.id,p.workspace_id,w.name as workspace_name,p.plan_code,p.amount_paise,p.upi_reference,p.payer_name,p.status,p.created_at from payment_requests p join workspaces w on w.id=p.workspace_id order by p.created_at desc limit 100'),
    one('select upi_id,payee_name,instructions,upi_qr_data_url from platform_billing_settings where id=true'),
  ])
  return json({ admin: { role: admin.role }, summary, workspaces, payments, billingSettings })
}

export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const admin = await getPlatformAdmin()
  if (!admin || admin.role !== 'super_admin') return fail(403, 'super_admin_required', 'Only a Super Admin can change platform state.')
  const body = await req.json().catch(() => null) as { action?: string; workspaceId?: string; status?: string; reason?: string; upiId?: string; payeeName?: string; instructions?: string } | null
  if (body?.action === 'billing_settings') {
    const upiId = body.upiId?.trim() ?? ''
    const payeeName = body.payeeName?.trim() ?? ''
    const instructions = body.instructions?.trim().slice(0,1000) ?? ''
    if ((upiId && !/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,64}$/.test(upiId)) || upiId.length > 120 || payeeName.length > 120 || !instructions) return fail(422,'invalid_billing_settings','Provide a valid UPI ID, payee name and instructions.')
    await q('update platform_billing_settings set upi_id=$1,payee_name=$2,instructions=$3,updated_at=now() where id=true',[upiId || null,payeeName || null,instructions])
    await q('insert into platform_audit_log(actor_user_id,action,target_type,detail) values($1,\'billing.settings_updated\',\'platform_billing\',$2)',[admin.userId,JSON.stringify({upiConfigured:Boolean(upiId),payeeConfigured:Boolean(payeeName),ip:clientIp(req)})])
    return json({ok:true})
  }
  if (!body || body.action !== 'workspace_status' || !body.workspaceId || !['active','suspended','closed'].includes(body.status ?? '')) return fail(422, 'invalid_action', 'Provide workspaceId and a valid workspace status.')
  const row = await one('update workspaces set status=$2,suspended_at=case when $2=\'suspended\' then now() else null end,suspended_reason=case when $2=\'suspended\' then left(coalesce($3,\'\'),500) else null end where id=$1 returning id', [body.workspaceId, body.status, body.reason ?? ''])
  if (!row) return fail(404, 'workspace_not_found', 'Workspace not found.')
  await q('insert into platform_audit_log (actor_user_id,action,target_type,target_id,detail) values ($1,\'workspace.status_changed\',\'workspace\',$2,$3)', [admin.userId, body.workspaceId, JSON.stringify({ status: body.status, reason: body.reason ?? '', ip: clientIp(req) })])
  return json({ ok: true })
}
