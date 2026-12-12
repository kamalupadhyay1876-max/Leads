import { getSession } from '@/lib/auth'
import { hashToken } from '@/lib/crypto'
import { tx } from '@/lib/db'
import { fail,guard,json } from '@/lib/http'
export const dynamic='force-dynamic'
export async function POST(req:Request){const blocked=guard(req);if(blocked)return blocked;const s=await getSession().catch(()=>null);if(!s)return fail(401,'unauthorised','Sign in using the email address that received the invitation.')
 const b=await req.json().catch(()=>null) as {token?:string}|null;if(!b?.token||b.token.length>256)return fail(422,'invalid_token','Invitation token required.')
 const wid=await tx(async c=>{const r=await c.query("select i.id,i.workspace_id,i.email,i.role,w.status from invites i join workspaces w on w.id=i.workspace_id where i.token_hash=$1 and i.accepted_at is null and i.expires_at>now() for update of i",[hashToken(b.token!)]);const i=r.rows[0] as {id:string;workspace_id:string;email:string;role:string;status:string}|undefined
 if(!i||i.email.toLowerCase()!==s.email.toLowerCase()||i.status!=='active')return null
 await c.query('insert into memberships(workspace_id,user_id,role) values($1,$2,$3) on conflict(workspace_id,user_id) do nothing',[i.workspace_id,s.userId,i.role]);await c.query('update invites set accepted_at=now() where id=$1',[i.id]);await c.query('update sessions set active_workspace_id=$2 where id=$1',[s.sessionId,i.workspace_id]);return i.workspace_id})
 if(!wid)return fail(400,'invalid_invite','Invitation is invalid, expired, already used, or addressed to a different email.')
 return json({ok:true,workspaceId:wid})}
