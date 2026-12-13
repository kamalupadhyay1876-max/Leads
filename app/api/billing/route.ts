import { getSession } from '@/lib/auth'
import { getPlatformAdmin } from '@/lib/platform-admin'
import { one,q,tx } from '@/lib/db'
import { fail,guard,json } from '@/lib/http'

export const dynamic='force-dynamic'
const PLANS:Record<string,number>={starter:49900,growth:149900,business:399900}
export async function GET() {
 const s=await getSession().catch(()=>null); if(!s) return fail(401,'unauthorised','Sign in.')
 if(s.role!=='owner') return fail(403,'owner_required','Only the workspace owner can access billing.')
 const [settings,subscription,requests]=await Promise.all([
  one('select upi_id,payee_name,instructions from platform_billing_settings where id=true'),
  one('select plan_code,status,billing_cycle,amount_paise,current_period_end from subscriptions where workspace_id=$1',[s.workspaceId]),
  q('select id,plan_code,amount_paise,upi_reference,status,created_at,review_note from payment_requests where workspace_id=$1 order by created_at desc limit 20',[s.workspaceId])
 ])
 return json({settings,subscription,requests,plans:Object.entries(PLANS).map(([code,amount])=>({code,amountPaise:amount}))})
}
export async function POST(req:Request) {
 const blocked=guard(req); if(blocked) return blocked
 const s=await getSession().catch(()=>null); if(!s) return fail(401,'unauthorised','Sign in.')
 if(s.role!=='owner') return fail(403,'owner_required','Only the workspace owner can submit subscription payments.')
 const b=await req.json().catch(()=>null) as {planCode?:string;upiReference?:string;payerName?:string}|null
 const planCode=b?.planCode, upiReference=b?.upiReference, payerName=b?.payerName
 if(typeof planCode!=='string'||!Object.prototype.hasOwnProperty.call(PLANS,planCode)||typeof upiReference!=='string'||upiReference.trim().length<6||upiReference.length>80||typeof payerName!=='string'||!payerName.trim()||payerName.length>80) return fail(422,'invalid_payment_request','Select a plan and enter a valid UPI reference and payer name.')
 const amountPaise=PLANS[planCode]
 try {
  const result=await tx(async c=>{
   // Serialize submissions per workspace: parallel requests cannot create
   // multiple pending reviews even when customers submit different UTRs.
   await c.query('select id from workspaces where id=$1 for update',[s.workspaceId])
   const pending=await c.query("select id from payment_requests where workspace_id=$1 and status='pending' limit 1",[s.workspaceId])
   if(pending.rows.length) return {kind:'pending' as const}
   const created=await c.query('insert into payment_requests(workspace_id,plan_code,amount_paise,upi_reference,payer_name) values($1,$2,$3,$4,$5) returning id',[s.workspaceId,planCode,amountPaise,upiReference.trim(),payerName.trim()])
   return {kind:'created' as const,id:(created.rows[0] as {id:string}).id}
  })
  if(result.kind==='pending') return fail(409,'payment_pending','A payment request is already awaiting review.')
  return json({ok:true,id:result.id},{status:201})
 } catch(error) {
  if(typeof error==='object' && error!==null && 'code' in error && (error as {code?:string}).code==='23505') return fail(409,'reference_used','This UPI reference has already been submitted.')
  throw error
 }
}
export async function PATCH(req:Request) {
 const blocked=guard(req); if(blocked) return blocked
 const a=await getPlatformAdmin(); if(!a || a.role!=='super_admin') return fail(403,'super_admin_required','Super Admin access required.')
 const b=await req.json().catch(()=>null) as {requestId?:string;decision?:string;note?:string}|null
 if(!b?.requestId || !['approve','reject'].includes(b.decision??'')) return fail(422,'invalid_review','Payment request and decision are required.')
 if(b.decision==='reject' && (b.note?.trim().length??0)<5) return fail(422,'review_reason_required','A clear rejection reason of at least 5 characters is required.')
 const result=await tx(async c=>{
  const got=await c.query('select * from payment_requests where id=$1 for update',[b.requestId])
  const p=got.rows[0] as {id:string;workspace_id:string;plan_code:string;amount_paise:number;status:string}|undefined
  if(!p || p.status!=='pending') return false
  await c.query('update payment_requests set status=$2,reviewed_by=$3,reviewed_at=now(),review_note=$4 where id=$1',[p.id,b.decision==='approve'?'approved':'rejected',a.userId,(b.note??'').slice(0,500)])
  if(b.decision==='approve') await c.query(`insert into subscriptions(workspace_id,plan_code,status,amount_paise,billing_cycle,current_period_start,current_period_end)
    values($1,$2,'active',$3,'monthly',now(),now()+interval '1 month')
    on conflict(workspace_id) do update set plan_code=excluded.plan_code,status='active',amount_paise=excluded.amount_paise,current_period_start=now(),current_period_end=now()+interval '1 month',updated_at=now()`,[p.workspace_id,p.plan_code,p.amount_paise])
  await c.query('insert into platform_audit_log(actor_user_id,action,target_type,target_id,detail) values($1,$2,\'payment_request\',$3,$4)',[a.userId,b.decision==='approve'?'payment.approved':'payment.rejected',p.id,JSON.stringify({workspaceId:p.workspace_id,note:b.note??''})])
  return true
 })
 if(!result) return fail(409,'already_reviewed','This request is no longer pending.')
 return json({ok:true})
}
