import { getSession } from '@/lib/auth'
import { open,seal } from '@/lib/crypto'
import { one,q } from '@/lib/db'
import { fail,guard,json,parseBody } from '@/lib/http'
import { z } from 'zod'

export const dynamic='force-dynamic'
const schema=z.object({botId:z.string().uuid(),channel:z.enum(['whatsapp','instagram'])})

export async function POST(req:Request){
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role))return fail(403,'forbidden','Workspace admin required.')
  const parsed=await parseBody(req,schema);if(!parsed.ok)return parsed.response
  const link=await one<{id:string;workspace_id:string;bot_id:string;channel:'whatsapp'|'instagram';provider_account_id:string|null;access_token_sealed:string|null}>(
    'select id,workspace_id,bot_id,channel,provider_account_id,access_token_sealed from automation_channel_links where bot_id=$1 and workspace_id=$2 and channel=$3',
    [parsed.data.botId,session.workspaceId,parsed.data.channel],
  )
  if(!link?.access_token_sealed||!link.provider_account_id)return fail(404,'channel_not_connected','This channel has no stored connection to refresh.')
  if(link.channel==='whatsapp')return fail(409,'reauthorize_required','WhatsApp token renewal is not automated in this release. Reconnect through the official Embedded Signup flow.')
  try{
    const token=open(link.access_token_sealed,`automation-channel|${link.workspace_id}|${link.bot_id}|${link.channel}`)
    const url=new URL('https://graph.instagram.com/refresh_access_token')
    url.searchParams.set('grant_type','ig_refresh_token')
    url.searchParams.set('access_token',token)
    const response=await fetch(url,{signal:AbortSignal.timeout(20000)})
    if(!response.ok)return fail(502,'token_refresh_failed','Instagram could not refresh this token. Reconnect the account if it has expired or been revoked.')
    const data=await response.json() as {access_token?:string;expires_in?:number}
    if(!data.access_token)return fail(502,'token_refresh_failed','Instagram did not return a refreshed token.')
    const sealed=seal(data.access_token,`automation-channel|${link.workspace_id}|${link.bot_id}|${link.channel}`)
    const expiry=data.expires_in?new Date(Date.now()+data.expires_in*1000):null
    await q(
      `update automation_channel_links set access_token_sealed=$2,token_expires_at=$3,status='connected',last_error=null,updated_at=now() where id=$1 and workspace_id=$4`,
      [link.id,sealed,expiry,session.workspaceId],
    )
    return json({ok:true,tokenExpiresAt:expiry})
  }catch{
    return fail(502,'token_refresh_failed','Instagram token refresh failed. Reconnect the account if needed.')
  }
}
