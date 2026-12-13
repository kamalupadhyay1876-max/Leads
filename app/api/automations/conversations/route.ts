import { getSession } from '@/lib/auth'
import { open } from '@/lib/crypto'
import { one, q } from '@/lib/db'
import { fail, guard, json, parseBody } from '@/lib/http'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

const stateSchema = z.object({ conversationId: z.string().uuid(), status: z.enum(['open','human','closed']) })
const sendSchema = z.object({ conversationId: z.string().uuid(), text: z.string().trim().min(1).max(1000) })
const graphVersion = () => process.env.META_GRAPH_VERSION || 'v27.0'

async function sendManual(channel: 'whatsapp'|'instagram', accountId: string, token: string, recipient: string, text: string) {
  const endpoint = channel === 'whatsapp'
    ? `https://graph.facebook.com/${graphVersion()}/${accountId}/messages`
    : `https://graph.instagram.com/${graphVersion()}/${accountId}/messages`
  const payload = channel === 'whatsapp'
    ? { messaging_product:'whatsapp',recipient_type:'individual',to:recipient,type:'text',text:{preview_url:false,body:text} }
    : { recipient:{id:recipient},message:{text} }
  const response = await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)})
  if(!response.ok) throw new Error('Meta send failed with HTTP '+response.status)
  const data=await response.json() as {messages?:Array<{id?:string}>;message_id?:string}
  return data.messages?.[0]?.id??data.message_id??null
}

export async function GET(req: Request) {
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  const url=new URL(req.url),botId=url.searchParams.get('botId'),conversationId=url.searchParams.get('conversationId')
  if(conversationId){
    const conversation=await one(
      'select id,bot_id,channel,status,external_user_id,last_user_message_at,last_message_at from automation_conversations where id=$1 and workspace_id=$2',
      [conversationId,session.workspaceId],
    )
    if(!conversation)return fail(404,'conversation_not_found','Conversation not found.')
    const messages=await q(
      'select id,direction,body,delivery_status,created_at from automation_messages where conversation_id=$1 and workspace_id=$2 order by created_at asc limit 200',
      [conversationId,session.workspaceId],
    )
    return json({conversation,messages})
  }
  if(botId){
    const bot=await one('select id from automation_bots where id=$1 and workspace_id=$2',[botId,session.workspaceId])
    if(!bot)return fail(404,'bot_not_found','Assistant not found.')
  }
  const conversations=await q(
    `select c.id,c.bot_id,c.channel,c.status,c.external_user_id,c.last_user_message_at,c.last_message_at,
       b.name as bot_name,m.body as last_message
     from automation_conversations c
     join automation_bots b on b.id=c.bot_id and b.workspace_id=c.workspace_id
     left join lateral (select body from automation_messages where conversation_id=c.id and workspace_id=c.workspace_id order by created_at desc limit 1) m on true
     where c.workspace_id=$1 and ($2::uuid is null or c.bot_id=$2)
     order by c.updated_at desc limit 100`,
    [session.workspaceId,botId],
  )
  return json({conversations})
}

export async function PATCH(req: Request) {
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  const parsed=await parseBody(req,stateSchema);if(!parsed.ok)return parsed.response
  const current=await one<{id:string;status:string}>(
    'select id,status from automation_conversations where id=$1 and workspace_id=$2',
    [parsed.data.conversationId,session.workspaceId],
  )
  if(!current)return fail(404,'conversation_not_found','Conversation not found.')
  if(current.status==='opted_out')return fail(409,'conversation_opted_out','An opted-out conversation cannot be resumed from the inbox.')
  const updated=await one(
    'update automation_conversations set status=$3,updated_at=now() where id=$1 and workspace_id=$2 returning id,status',
    [parsed.data.conversationId,session.workspaceId,parsed.data.status],
  )
  if(!updated)return fail(404,'conversation_not_found','Conversation not found.')
  return json({ok:true,conversation:updated})
}

export async function POST(req: Request) {
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  const parsed=await parseBody(req,sendSchema);if(!parsed.ok)return parsed.response
  const row=await one<{
    id:string;workspace_id:string;channel:'whatsapp'|'instagram';external_user_id:string;status:string;
    last_user_message_at:string|null;provider_account_id:string;access_token_sealed:string;bot_id:string;
  }>(
    `select c.id,c.workspace_id,c.channel,c.external_user_id,c.status,c.last_user_message_at,
            l.provider_account_id,l.access_token_sealed,l.bot_id
       from automation_conversations c
       join automation_channel_links l on l.id=c.channel_link_id and l.workspace_id=c.workspace_id
      where c.id=$1 and c.workspace_id=$2 and l.status='connected'`,
    [parsed.data.conversationId,session.workspaceId],
  )
  if(!row)return fail(404,'conversation_not_found','Connected conversation not found.')
  if(row.status==='opted_out')return fail(409,'conversation_opted_out','This customer opted out of automated messages. Do not send a manual reply unless the customer clearly opts back in.')
  if(row.status==='closed')return fail(409,'conversation_closed','Reopen this conversation before sending a reply.')
  if(!row.last_user_message_at || Date.now()-new Date(row.last_user_message_at).getTime()>24*60*60*1000) {
    return fail(409,'reply_window_closed','The 24-hour reply window has closed. Use an approved provider template where permitted.')
  }
  try {
    const token=open(row.access_token_sealed,`automation-channel|${row.workspace_id}|${row.bot_id}|${row.channel}`)
    const externalId=await sendManual(row.channel,row.provider_account_id,token,row.external_user_id,parsed.data.text)
    const message=await one(
      `insert into automation_messages(workspace_id,conversation_id,direction,body,external_message_id,delivery_status)
       values($1,$2,'outbound',$3,$4,'sent') returning id,direction,body,delivery_status,created_at`,
      [row.workspace_id,row.id,parsed.data.text,externalId],
    )
    await q(`update automation_conversations set status='human',updated_at=now(),last_message_at=now() where id=$1 and workspace_id=$2`,[row.id,row.workspace_id])
    return json({ok:true,message})
  } catch(error) {
    return fail(502,'provider_send_failed',error instanceof Error?error.message:'Could not send message.')
  }
}
