import { z } from 'zod'
import { hashPassword, hashToken, newToken } from '@/lib/crypto'
import { one, q, tx } from '@/lib/db'
import { clientIp, fail, guard, json, parseBody } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { sendMail } from '@/lib/mailer'

export const dynamic = 'force-dynamic'
const schema = z.object({
 name:z.string().trim().min(2).max(80),
 email:z.string().trim().email().max(254),
 password:z.string().min(10).max(128),
 workspace:z.string().trim().min(2).max(80),
 slug:z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,40}$/),
})

export async function POST(req:Request) {
 const blocked=guard(req); if(blocked) return blocked
 const ip=clientIp(req)
 const gate=await limit(`business-signup:${ip}`,5,60*60*1000)
 if(!gate.ok) return fail(429,'rate_limited','Too many signup attempts. Try again later.')
 const parsed=await parseBody(req,schema); if(!parsed.ok) return parsed.response
 const data=parsed.data
 const email=data.email.toLowerCase()
 const exists=await one('select id from users where lower(email)=$1',[email])
 if(exists) return fail(409,'email_exists','An account already exists for this email.')
 const slug=await one('select id from workspaces where slug=$1',[data.slug])
 if(slug) return fail(409,'slug_taken','This workspace address is already in use.')
 const token=newToken()
 const passwordHash=await hashPassword(data.password)
 await tx(async c=>{
   await c.query('delete from pending_business_signups where expires_at < now()')
   await c.query('delete from pending_business_signups where lower(email)=$1',[email])
   await c.query(`insert into pending_business_signups(email,name,workspace_name,workspace_slug,password_hash,token_hash,expires_at)
     values($1,$2,$3,$4,$5,$6,now()+interval '30 minutes')`,
     [email,data.name,data.workspace,data.slug,passwordHash,hashToken(token)])
 })
 const origin=new URL(req.url).origin
 const link=`${origin}/verify-email?token=${encodeURIComponent(token)}`
 const sent=await sendMail({to:email,subject:'Verify your LEads business account',text:`Verify your email within 30 minutes: ${link}`})
 if(!sent.ok) {
   await q('delete from pending_business_signups where lower(email)=$1',[email])
   return fail(503,'email_delivery_unavailable','We could not send the verification email. Please try again later.')
 }
 return json({ok:true,message:'Verification email sent. The link expires in 30 minutes.'},{status:202})
}
