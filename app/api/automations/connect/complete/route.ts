import { getSession } from '@/lib/auth'
import { hashToken,seal } from '@/lib/crypto'
import { one,tx } from '@/lib/db'
import { fail,guard,json,parseBody } from '@/lib/http'
import { z } from 'zod'

export const dynamic='force-dynamic'
const schema=z.object({
  state:z.string().min(20).max(256),
  code:z.string().min(10).max(4096),
  phoneNumberId:z.string().min(3).max(100),
  wabaId:z.string().min(3).max(100),
  businessId:z.string().max(100).optional(),
})
const graphVersion=()=>process.env.META_GRAPH_VERSION||'v27.0'

export async function POST(req:Request){
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role))return fail(403,'forbidden','Workspace admin required.')
  const parsed=await parseBody(req,schema);if(!parsed.ok)return parsed.response
  const data=parsed.data
  const pending=await one<{id:string;workspace_id:string;bot_id:string;channel_link_id:string}>(
    `select id,workspace_id,bot_id,channel_link_id from automation_oauth_states
      where state_hash=$1 and channel='whatsapp' and workspace_id=$2 and created_by=$3
        and used_at is null and expires_at>now()`,
    [hashToken(data.state),session.workspaceId,session.userId],
  )
  if(!pending)return fail(400,'invalid_oauth_state','This WhatsApp connection session expired or was already used.')
  const appId=process.env.META_APP_ID||'',appSecret=process.env.META_APP_SECRET||''
  if(!appId||!appSecret)return fail(503,'meta_app_not_configured','Meta App ID and App Secret are not configured on the platform.')
  try{
    const redirectUri=process.env.META_WHATSAPP_REDIRECT_URI||new URL(req.url).origin
    const exchangeUrl=new URL(`https://graph.facebook.com/${graphVersion()}/oauth/access_token`)
    exchangeUrl.searchParams.set('client_id',appId)
    exchangeUrl.searchParams.set('client_secret',appSecret)
    exchangeUrl.searchParams.set('redirect_uri',redirectUri)
    exchangeUrl.searchParams.set('code',data.code)
    const exchange=await fetch(exchangeUrl,{signal:AbortSignal.timeout(20000)})
    if(!exchange.ok)throw new Error('Meta authorization code exchange failed')
    const tokenData=await exchange.json() as {access_token?:string;expires_in?:number}
    if(!tokenData.access_token)throw new Error('Meta did not return an access token')

    const debugUrl=new URL(`https://graph.facebook.com/${graphVersion()}/debug_token`)
    debugUrl.searchParams.set('input_token',tokenData.access_token)
    debugUrl.searchParams.set('access_token',appId+'|'+appSecret)
    const debugResponse=await fetch(debugUrl,{signal:AbortSignal.timeout(20000)})
    if(!debugResponse.ok)throw new Error('Meta could not validate the connected access token')
    const debug=await debugResponse.json() as {data?:{is_valid?:boolean;app_id?:string;scopes?:string[]}}
    const scopes=debug.data?.scopes||[]
    if(!debug.data?.is_valid||debug.data.app_id!==appId)throw new Error('Meta access token is invalid or belongs to another app')
    if(!scopes.includes('whatsapp_business_messaging')||!scopes.includes('whatsapp_business_management'))throw new Error('Required WhatsApp messaging and management permissions were not granted')

    const phoneUrl=new URL(`https://graph.facebook.com/${graphVersion()}/${data.phoneNumberId}`)
    phoneUrl.searchParams.set('fields','id,display_phone_number,verified_name,whatsapp_business_account')
    phoneUrl.searchParams.set('access_token',tokenData.access_token)
    const phoneResponse=await fetch(phoneUrl,{signal:AbortSignal.timeout(20000)})
    if(!phoneResponse.ok)throw new Error('Meta could not verify the selected WhatsApp phone number')
    const phone=await phoneResponse.json() as {id?:string;display_phone_number?:string;verified_name?:string;whatsapp_business_account?:{id?:string}}
    if(phone.id!==data.phoneNumberId||phone.whatsapp_business_account?.id!==data.wabaId)throw new Error('The selected phone number does not belong to the shared WhatsApp Business Account')

    const subscribeUrl=new URL(`https://graph.facebook.com/${graphVersion()}/${data.wabaId}/subscribed_apps`)
    subscribeUrl.searchParams.set('access_token',tokenData.access_token)
    const subscribed=await fetch(subscribeUrl,{method:'POST',signal:AbortSignal.timeout(20000)})
    if(!subscribed.ok)throw new Error('Could not subscribe the WhatsApp Business Account to LEads webhooks')
    const sealed=seal(tokenData.access_token,`automation-channel|${pending.workspace_id}|${pending.bot_id}|whatsapp`)
    const expiry=tokenData.expires_in?new Date(Date.now()+tokenData.expires_in*1000):null
    const saved=await tx(async c=>{
      const state=await c.query('update automation_oauth_states set used_at=now() where id=$1 and used_at is null and expires_at>now() returning id',[pending.id])
      if(!state.rows.length)return false
      await c.query(
        `update automation_channel_links set status='connected',provider_account_id=$2,provider_business_id=$3,
           access_token_sealed=$4,token_expires_at=$5,granted_scopes=$6,last_error=null,display_name=$7,connected_at=now(),updated_at=now()
         where id=$1 and workspace_id=$8 and channel='whatsapp'`,
        [pending.channel_link_id,data.phoneNumberId,data.wabaId,sealed,expiry,scopes,phone.verified_name||phone.display_phone_number||'WhatsApp Business',pending.workspace_id],
      )
      return true
    })
    if(!saved)return fail(409,'oauth_state_used','This connection session was already completed.')
    return json({ok:true,channel:'whatsapp',displayName:phone.verified_name||phone.display_phone_number||'WhatsApp Business'})
  }catch(error){
    const message=error instanceof Error?error.message:'WhatsApp connection failed'
    return fail(502,'whatsapp_connect_failed',message)
  }
}
