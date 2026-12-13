import { getSession } from '@/lib/auth'
import { seal } from '@/lib/crypto'
import { one,q } from '@/lib/db'
import { fail,guard,json } from '@/lib/http'

export const dynamic='force-dynamic'
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}) {
 const s=await getSession().catch(()=>null); if(!s) return fail(401,'unauthorised','Sign in.')
 const {id}=await params
 const rows=await q('select id,label,secret_hint,created_at,updated_at from workspace_integration_secrets where workspace_id=$1 and revoked_at is null and connector_id=$2',[s.workspaceId,id])
 return json({secrets:rows})
}
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}) {
 const blocked=guard(req); if(blocked) return blocked
 const s=await getSession().catch(()=>null); if(!s) return fail(401,'unauthorised','Sign in.')
 if(!['owner','admin'].includes(s.role)) return fail(403,'forbidden','Workspace admin required.')
 const {id}=await params
 const b=await req.json().catch(()=>null) as {provider?:string;label?:string;secret?:string}|null
 if(!b || !['google','meta','whatsapp','webhook','custom'].includes(b.provider??'') || !b.label?.trim() || b.label.length>60 || !b.secret || b.secret.length>10000) return fail(422,'invalid_secret','Provider, label and secret are required.')
 const connector=await one('select id from connectors where id=$1 and workspace_id=$2 and revoked_at is null',[id,s.workspaceId])
 if(!connector) return fail(404,'connector_not_found','Integration not found in this workspace.')
 const envelope=seal(b.secret,`workspace-integration|${s.workspaceId}|${id}|${b.provider}`)
 const hint='••••'+b.secret.slice(-4)
 const saved=await one('insert into workspace_integration_secrets(workspace_id,connector_id,provider,label,secret_sealed,secret_hint,created_by) values($1,$2,$3,$4,$5,$6,$7) returning id',[s.workspaceId,id,b.provider,b.label.trim(),envelope,hint,s.userId])
 return json({ok:true,id:saved?.id,hint},{status:201})
}
export async function DELETE(req:Request,{params}:{params:Promise<{id:string}>}) {
 const blocked=guard(req); if(blocked) return blocked
 const s=await getSession().catch(()=>null); if(!s) return fail(401,'unauthorised','Sign in.')
 if(!['owner','admin'].includes(s.role)) return fail(403,'forbidden','Workspace admin required.')
 const {id}=await params
 const secretId=new URL(req.url).searchParams.get('secretId')
 if(!secretId) return fail(422,'secret_required','Secret ID required.')
 const removed=await one('update workspace_integration_secrets set revoked_at=now() where id=$1 and workspace_id=$2 and connector_id=$3 and revoked_at is null returning id',[secretId,s.workspaceId,id])
 if(!removed) return fail(404,'not_found','Secret not found.')
 return json({ok:true})
}
