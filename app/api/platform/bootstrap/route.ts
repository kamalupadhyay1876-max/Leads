import { getSession } from '@/lib/auth'
import { timingSafeEqualStr } from '@/lib/crypto'
import { tx } from '@/lib/db'
import { clientIp,fail,guard,json } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
export const dynamic='force-dynamic'
const PLATFORM_BOOTSTRAP_LOCK = 73190422
export async function POST(req:Request){
 const blocked=guard(req);if(blocked)return blocked
 const gate=await limit('platform-claim:'+clientIp(req),5,60*60*1000);if(!gate.ok)return fail(429,'rate_limited','Too many setup attempts. Try again later.')
 const s=await getSession().catch(()=>null);if(!s)return fail(401,'unauthorised','Sign in first.')
 const b=await req.json().catch(()=>null) as {bootstrapCode?:string}|null
 const secret=process.env.BOOTSTRAP_TOKEN??''
 if(secret.length<32)return fail(503,'bootstrap_unavailable','Set a 32+ character BOOTSTRAP_TOKEN in Railway Variables before platform setup.')
 if(!b?.bootstrapCode||!timingSafeEqualStr(b.bootstrapCode,secret))return fail(403,'invalid_bootstrap','The one-time platform bootstrap code is incorrect.')
 const claimed=await tx(async c=>{
  await c.query('select pg_advisory_xact_lock($1)',[PLATFORM_BOOTSTRAP_LOCK])
  const count=await c.query('select count(*)::int as count from platform_admins')
  if(Number((count.rows[0] as {count:number}).count)>0)return false
  await c.query("insert into platform_admins(user_id,role) values($1,'super_admin') on conflict(user_id) do nothing",[s.userId])
  await c.query("insert into platform_audit_log(actor_user_id,action,target_type,target_id) values($1,'platform.bootstrap_claimed','user',$1::text)",[s.userId])
  return true
 })
 if(!claimed)return fail(409,'bootstrap_closed','Platform administrator bootstrap has already been claimed.')
 return json({ok:true})
}
