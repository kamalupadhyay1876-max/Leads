import { cookies } from 'next/headers'
import { cookieOptions, createSession } from '@/lib/auth'
import { hashToken } from '@/lib/crypto'
import { one, tx } from '@/lib/db'
import { clientIp, fail, guard, json } from '@/lib/http'

export const dynamic='force-dynamic'
export async function POST(req:Request) {
 const blocked=guard(req); if(blocked) return blocked
 const body=await req.json().catch(()=>null) as {token?:string}|null
 if(!body?.token || body.token.length>256) return fail(422,'invalid_token','A valid verification token is required.')
 const result=await tx(async c=>{
  const found=await c.query(`select * from pending_business_signups where token_hash=$1 and expires_at>now() for update`,[hashToken(body.token!)])
  const p=found.rows[0] as {email:string;name:string;workspace_name:string;workspace_slug:string;password_hash:string}|undefined
  if(!p) return null
  const already=await c.query('select id from users where lower(email)=lower($1)',[p.email])
  if(already.rows.length) { await c.query('delete from pending_business_signups where token_hash=$1',[hashToken(body.token!)]); return null }
  const u=(await c.query('insert into users(email,name,password_hash) values($1,$2,$3) returning id',[p.email,p.name,p.password_hash])).rows[0] as {id:string}
  const w=(await c.query('insert into workspaces(name,slug) values($1,$2) returning id',[p.workspace_name,p.workspace_slug])).rows[0] as {id:string}
  await c.query("insert into memberships(workspace_id,user_id,role) values($1,$2,'owner')",[w.id,u.id])
  await c.query('insert into workspace_settings(workspace_id) values($1)',[w.id])
  await c.query('delete from pending_business_signups where lower(email)=lower($1)',[p.email])
  return {userId:u.id,workspaceId:w.id}
 })
 if(!result) return fail(400,'expired_or_used','This verification link is invalid, expired, or already used.')
 const session=await createSession(result.userId,{ip:clientIp(req),userAgent:req.headers.get('user-agent')??''})
 const jar=await cookies(); jar.set({...cookieOptions(session.expires),value:session.token})
 return json({ok:true,workspaceId:result.workspaceId})
}
