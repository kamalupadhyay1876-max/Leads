import { getSession } from '@/lib/auth'
import { hashToken,newToken } from '@/lib/crypto'
import { one,q,tx } from '@/lib/db'
import { fail,guard,json } from '@/lib/http'
import { sendMail } from '@/lib/mailer'
export const dynamic='force-dynamic'
export async function GET(){const s=await getSession().catch(()=>null);if(!s)return fail(401,'unauthorised','Sign in.')
 if(!['owner','admin'].includes(s.role))return fail(403,'forbidden','Workspace admin required.')
 const members=await q('select u.id,u.name,u.email,m.role,u.created_at,u.last_login_at from memberships m join users u on u.id=m.user_id where m.workspace_id=$1 order by m.created_at asc',[s.workspaceId])
 const invites=await q('select id,email,role,created_at,expires_at from invites where workspace_id=$1 and accepted_at is null and expires_at>now() order by created_at desc',[s.workspaceId])
 return json({members,invites,you:s.userId,canManage:s.role==='owner',canInvite:['owner','admin'].includes(s.role),canInviteAdmin:s.role==='owner',privateMode:false})}
export async function POST(req:Request){const blocked=guard(req);if(blocked)return blocked;const s=await getSession().catch(()=>null);if(!s)return fail(401,'unauthorised','Sign in.')
 if(!['owner','admin'].includes(s.role))return fail(403,'forbidden','Workspace admin required.')
 const b=await req.json().catch(()=>null) as {email?:string;role?:string}|null;const email=b?.email?.trim().toLowerCase()
 if(!b||!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['admin','member'].includes(b.role??''))return fail(422,'invalid_invite','Enter a valid email and choose admin or member.')
 if(s.role==='admin'&&b.role==='admin')return fail(403,'owner_required','Only the workspace owner can invite another admin.')
 const exists=await one('select 1 from memberships m join users u on u.id=m.user_id where m.workspace_id=$1 and lower(u.email)=$2',[s.workspaceId,email]);if(exists)return fail(409,'already_member','This person is already in the workspace.')
 const token=newToken();const invite=await one<{id:string}>("insert into invites(workspace_id,email,role,token_hash,invited_by,expires_at) values($1,$2,$3,$4,$5,now()+interval '7 days') on conflict do nothing returning id",[s.workspaceId,email,b.role,hashToken(token),s.userId])
 if(!invite)return fail(409,'invite_exists','An active invitation already exists for this email.')
 const link='/join?token='+encodeURIComponent(token);const sent=await sendMail({to:email,subject:'You are invited to '+s.workspaceName+' on LEads',text:'You have been invited as '+b.role+'. Sign in with this email and accept: '+new URL(link,req.url).toString()})
 if(!sent.ok){await q('delete from invites where id=$1',[invite.id]);return fail(503,'email_delivery_unavailable','Invitation email could not be sent. Configure transactional email and try again.')}
 return json({ok:true,inviteId:invite.id,link},{status:201})}
export async function PATCH(req:Request){const blocked=guard(req);if(blocked)return blocked;const s=await getSession().catch(()=>null);if(!s)return fail(401,'unauthorised','Sign in.')
 if(s.role!=='owner')return fail(403,'owner_required','Only the workspace owner can change roles.')
 const b=await req.json().catch(()=>null) as {userId?:string;role?:string}|null;if(!b?.userId||!['admin','member'].includes(b.role??''))return fail(422,'invalid_role','Choose admin or member.')
 if(b.userId===s.userId)return fail(409,'self_change','You cannot change your own role.')
 const updated=await one('update memberships set role=$3 where workspace_id=$1 and user_id=$2 and role<>\'owner\' returning user_id',[s.workspaceId,b.userId,b.role]);if(!updated)return fail(404,'member_not_found','Member not found or is the workspace owner.')
 return json({ok:true})}
export async function DELETE(req:Request){const blocked=guard(req);if(blocked)return blocked;const s=await getSession().catch(()=>null);if(!s)return fail(401,'unauthorised','Sign in.')
 if(s.role!=='owner')return fail(403,'owner_required','Only the workspace owner can remove members or invitations.')
 const url=new URL(req.url),userId=url.searchParams.get('userId'),inviteId=url.searchParams.get('inviteId')
 if(inviteId){await q('delete from invites where id=$1 and workspace_id=$2 and accepted_at is null',[inviteId,s.workspaceId]);return json({ok:true})}
 if(!userId||userId===s.userId)return fail(422,'invalid_member','Choose another member.')
 await tx(async c=>{await c.query("delete from memberships where workspace_id=$1 and user_id=$2 and role<>'owner'",[s.workspaceId,userId]);await c.query('update sessions set active_workspace_id=null where user_id=$1 and active_workspace_id=$2',[userId,s.workspaceId])})
 return json({ok:true})}
