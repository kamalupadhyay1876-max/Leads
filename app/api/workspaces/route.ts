import { getSession } from '@/lib/auth'
import { one, q } from '@/lib/db'
import { fail, guard, json } from '@/lib/http'

export const dynamic='force-dynamic'
export async function GET() {
 const s=await getSession().catch(()=>null); if(!s) return fail(401,'unauthorised','Sign in.')
 const workspaces=await q(`select w.id,w.name,w.slug,m.role,w.status from memberships m join workspaces w on w.id=m.workspace_id
 where m.user_id=$1 order by m.created_at asc`,[s.userId])
 return json({workspaces,activeWorkspaceId:s.workspaceId})
}
export async function POST(req:Request) {
 const blocked=guard(req); if(blocked) return blocked
 const s=await getSession().catch(()=>null); if(!s) return fail(401,'unauthorised','Sign in.')
 const body=await req.json().catch(()=>null) as {workspaceId?:string}|null
 if(!body?.workspaceId) return fail(422,'workspace_required','Choose a workspace.')
 const member=await one<{id:string;status:string}>('select w.id,w.status from memberships m join workspaces w on w.id=m.workspace_id where m.user_id=$1 and w.id=$2',[s.userId,body.workspaceId])
 if(!member) return fail(403,'workspace_forbidden','You do not belong to this workspace.')
 if(member.status!=='active') return fail(403,'workspace_unavailable','This workspace is not active.')
 await q('update sessions set active_workspace_id=$2 where id=$1',[s.sessionId,member.id])
 return json({ok:true,workspaceId:member.id})
}
