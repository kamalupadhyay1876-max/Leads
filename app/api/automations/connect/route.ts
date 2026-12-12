import { getSession } from '@/lib/auth'
import { hashToken,newToken,open } from '@/lib/crypto'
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
  const {botId,channel}=parsed.data
  const bot=await one<{id:string}>('select id from automation_bots where id=$1 and workspace_id=$2',[botId,session.workspaceId])
  if(!bot)return fail(404,'bot_not_found','Assistant not found in this workspace.')
  const link=await one<{id:string}>(
    'select id from automation_channel_links where bot_id=$1 and workspace_id=$2 and channel=$3',
    [botId,session.workspaceId,channel],
  )
  if(!link)return fail(409,'channel_not_prepared','Add this channel to the assistant before connecting it.')
  const appId=channel==='instagram'?(process.env.META_IG_APP_ID||process.env.META_APP_ID):(process.env.META_APP_ID||'')
  const appSecret=channel==='instagram'?(process.env.META_IG_APP_SECRET||process.env.META_APP_SECRET):(process.env.META_APP_SECRET||'')
  if(!appId||!appSecret)return fail(503,'meta_app_not_configured','The platform owner must configure the Meta App ID and App Secret on the server first.')
  if(channel==='whatsapp'&&!process.env.META_WHATSAPP_CONFIG_ID)return fail(503,'whatsapp_signup_not_configured','The platform owner must configure META_WHATSAPP_CONFIG_ID for the official WhatsApp Embedded Signup flow.')
  const origin=new URL(req.url).origin
  const redirectUri=channel==='instagram'?(process.env.META_IG_REDIRECT_URI||origin+'/api/automations/connect/callback'):(process.env.META_WHATSAPP_REDIRECT_URI||origin)
  const state=newToken()
  await q(
    `delete from automation_oauth_states where expires_at<now() or (workspace_id=$1 and bot_id=$2 and channel=$3 and used_at is null)`,
    [session.workspaceId,botId,channel],
  )
  await q(
    `insert into automation_oauth_states(workspace_id,bot_id,channel_link_id,channel,state_hash,created_by,expires_at)
     values($1,$2,$3,$4,$5,$6,now()+interval '10 minutes')`,
    [session.workspaceId,botId,link.id,channel,hashToken(state),session.userId],
  )
  if(channel==='whatsapp')return json({channel,appId,configId:process.env.META_WHATSAPP_CONFIG_ID,state,redirectUri,solutionId:process.env.META_WHATSAPP_SOLUTION_ID||null})
  const params=new URLSearchParams({
    client_id:appId,
    redirect_uri:redirectUri,
    response_type:'code',
    scope:'instagram_business_basic,instagram_business_manage_messages',
    state,
  })
  return json({channel,authorizationUrl:'https://www.instagram.com/oauth/authorize?'+params.toString(),redirectUri})
}

export async function DELETE(req:Request){
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role))return fail(403,'forbidden','Workspace admin required.')
  const url=new URL(req.url),botId=url.searchParams.get('botId')||'',channel=url.searchParams.get('channel')||''
  if(!/^[0-9a-f-]{36}$/i.test(botId)||!['whatsapp','instagram'].includes(channel))return fail(422,'invalid_channel','Choose a valid assistant and channel.')
  const link=await one<{id:string;workspace_id:string;bot_id:string;channel:'whatsapp'|'instagram';provider_account_id:string|null;provider_business_id:string|null;access_token_sealed:string|null}>(
    'select id,workspace_id,bot_id,channel,provider_account_id,provider_business_id,access_token_sealed from automation_channel_links where bot_id=$1 and workspace_id=$2 and channel=$3',[botId,session.workspaceId,channel],
  )
  if(!link)return fail(404,'channel_not_found','Channel connection not found.')
  if(link.access_token_sealed&&link.provider_account_id){
    try{
      const token=open(link.access_token_sealed,`automation-channel|${link.workspace_id}|${link.bot_id}|${link.channel}`)
      const version=process.env.META_GRAPH_VERSION||'v27.0'
      const target=link.channel==='whatsapp'?link.provider_business_id:'me'
      if(target){
        const endpoint=new URL(`https://${link.channel==='whatsapp'?'graph.facebook.com':'graph.instagram.com'}/${version}/${target}/subscribed_apps`)
        endpoint.searchParams.set('access_token',token)
        await fetch(endpoint,{method:'DELETE',signal:AbortSignal.timeout(12000)})
      }
    }catch{/* Local revocation still prevents LEads from using the grant. */}
  }
  await q(`update automation_channel_links set status='not_connected',provider_account_id=null,provider_business_id=null,access_token_sealed=null,token_expires_at=null,granted_scopes='{}'::text[],webhook_verified_at=null,last_error=null,display_name=null,connected_at=null,updated_at=now() where id=$1 and workspace_id=$2`,[link.id,session.workspaceId])
  return json({ok:true})
}
