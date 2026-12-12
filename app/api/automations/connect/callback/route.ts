import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { hashToken,seal } from '@/lib/crypto'
import { one,tx,q } from '@/lib/db'

export const dynamic='force-dynamic'
const graphVersion=()=>process.env.META_GRAPH_VERSION||'v27.0'
const back=(req:Request,result:string)=>NextResponse.redirect(new URL('/workspace/automations?'+result,new URL(req.url).origin))

export async function GET(req:Request){
  const session=await getSession().catch(()=>null)
  if(!session)return back(req,'connect_error=signin_required')
  const url=new URL(req.url)
  const code=url.searchParams.get('code')||''
  const state=url.searchParams.get('state')||''
  if(url.searchParams.has('error')||!code||!state)return back(req,'connect_error=instagram_cancelled')
  const pending=await one<{id:string;workspace_id:string;bot_id:string;channel_link_id:string}>(
    `select id,workspace_id,bot_id,channel_link_id from automation_oauth_states
      where state_hash=$1 and channel='instagram' and workspace_id=$2 and created_by=$3
        and used_at is null and expires_at>now()`,
    [hashToken(state),session.workspaceId,session.userId],
  )
  if(!pending)return back(req,'connect_error=instagram_state_invalid')
  const appId=process.env.META_IG_APP_ID||process.env.META_APP_ID||''
  const appSecret=process.env.META_IG_APP_SECRET||process.env.META_APP_SECRET||''
  const redirectUri=process.env.META_IG_REDIRECT_URI||new URL('/api/automations/connect/callback',url.origin).toString()
  if(!appId||!appSecret)return back(req,'connect_error=meta_not_configured')
  try{
    const form=new FormData()
    form.set('client_id',appId)
    form.set('client_secret',appSecret)
    form.set('grant_type','authorization_code')
    form.set('redirect_uri',redirectUri)
    form.set('code',code)
    const shortResponse=await fetch('https://api.instagram.com/oauth/access_token',{method:'POST',body:form,signal:AbortSignal.timeout(20000)})
    if(!shortResponse.ok)throw new Error('Instagram authorization code exchange failed')
    const shortData=await shortResponse.json() as {access_token?:string;user_id?:string|number}
    if(!shortData.access_token)throw new Error('Instagram did not return an access token')
    const longUrl=new URL('https://graph.instagram.com/access_token')
    longUrl.searchParams.set('grant_type','ig_exchange_token')
    longUrl.searchParams.set('client_secret',appSecret)
    longUrl.searchParams.set('access_token',shortData.access_token)
    const longResponse=await fetch(longUrl,{signal:AbortSignal.timeout(20000)})
    if(!longResponse.ok)throw new Error('Instagram long-lived token exchange failed')
    const longData=await longResponse.json() as {access_token?:string;expires_in?:number}
    if(!longData.access_token)throw new Error('Instagram did not return a long-lived token')
    const meUrl=new URL('https://graph.instagram.com/me')
    meUrl.searchParams.set('fields','user_id,username')
    meUrl.searchParams.set('access_token',longData.access_token)
    const meResponse=await fetch(meUrl,{signal:AbortSignal.timeout(20000)})
    if(!meResponse.ok)throw new Error('Could not verify the Instagram professional account')
    const me=await meResponse.json() as {user_id?:string|number;id?:string|number;username?:string}
    const accountId=String(me.user_id||me.id||'')
    if(!accountId)throw new Error('Instagram account ID was not returned')
    const subscribeUrl=new URL(`https://graph.instagram.com/${graphVersion()}/${accountId}/subscribed_apps`)
    subscribeUrl.searchParams.set('subscribed_fields','messages')
    const subscribeResponse=await fetch(subscribeUrl,{method:'POST',headers:{Authorization:'Bearer '+longData.access_token},signal:AbortSignal.timeout(20000)})
    if(!subscribeResponse.ok)throw new Error('Instagram webhook subscription failed; check app webhook configuration and permissions')
    const sealed=seal(longData.access_token,`automation-channel|${pending.workspace_id}|${pending.bot_id}|instagram`)
    const expiry=longData.expires_in?new Date(Date.now()+longData.expires_in*1000):null
    const saved=await tx(async c=>{
      const state=await c.query('update automation_oauth_states set used_at=now() where id=$1 and used_at is null and expires_at>now() returning id',[pending.id])
      if(!state.rows.length)return false
      await c.query(
        `update automation_channel_links set status='connected',provider_account_id=$2,provider_business_id=null,
           access_token_sealed=$3,token_expires_at=$4,granted_scopes=$5,last_error=null,display_name=$6,connected_at=now(),updated_at=now()
         where id=$1 and workspace_id=$7 and channel='instagram'`,
        [pending.channel_link_id,accountId,sealed,expiry,['instagram_business_basic','instagram_business_manage_messages'],me.username||'Instagram account',pending.workspace_id],
      )
      return true
    })
    if(!saved)return back(req,'connect_error=instagram_state_used')
    return back(req,'connected=instagram')
  }catch(error){
    await q(`update automation_channel_links set status='needs_reauth',last_error=$2,updated_at=now() where id=$1 and workspace_id=$3`,[pending.channel_link_id,error instanceof Error?error.message.slice(0,300):'Instagram authorization failed',pending.workspace_id])
    return back(req,'connect_error=instagram_failed')
  }
}
