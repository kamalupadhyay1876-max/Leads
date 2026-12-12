import { getSession } from '@/lib/auth'
import { hashToken,newToken } from '@/lib/crypto'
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
  if(channel==='whatsapp')return json({channel,appId,configId:process.env.META_WHATSAPP_CONFIG_ID,state,redirectUri})
  const params=new URLSearchParams({
    client_id:appId,
    redirect_uri:redirectUri,
    response_type:'code',
    scope:'instagram_business_basic,instagram_business_manage_messages',
    state,
  })
  return json({channel,authorizationUrl:'https://www.instagram.com/oauth/authorize?'+params.toString(),redirectUri})
}
