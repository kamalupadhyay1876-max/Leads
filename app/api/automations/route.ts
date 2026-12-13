import { z } from 'zod'
import { getSession } from '@/lib/auth'
import { AUTOMATION_TEMPLATES, templateFor } from '@/lib/automation-templates'
import { one, q, tx } from '@/lib/db'
import { fail, guard, json, parseBody } from '@/lib/http'

export const dynamic = 'force-dynamic'

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  templateCode: z.string().min(2).max(40),
  channels: z.array(z.enum(['whatsapp','instagram'])).min(1).max(2).refine((items)=>new Set(items).size===items.length,'Channels must be unique.').default(['whatsapp','instagram']),
})
const updateSchema = z.object({
  botId: z.string().uuid(),
  name: z.string().trim().min(2).max(80).optional(),
  instructions: z.string().max(6000).optional(),
  businessProfile: z.object({
    businessName: z.string().max(120).optional(),
    address: z.string().max(300).optional(),
    hours: z.string().max(1000).optional(),
    phone: z.string().max(40).optional(),
    website: z.string().max(200).optional(),
    serviceArea: z.string().max(300).optional(),
  }).optional(),
  status: z.enum(['draft','testing','paused','active']).optional(),
})

export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401,'unauthorised','Sign in first.')
  if (!['owner','admin'].includes(session.role)) return fail(403,'forbidden','Workspace admin required.')
  const bots = await q(`select id,name,template_code,channels,business_profile,instructions,status,created_at,updated_at
    from automation_bots where workspace_id=$1 order by updated_at desc`,[session.workspaceId])
  const ids = bots.map((bot: any) => bot.id)
  const links = ids.length ? await q(`select bot_id,channel,status,display_name,connected_at from automation_channel_links
    where workspace_id=$1 and bot_id=any($2::uuid[])`,[session.workspaceId,ids]) : []
  const counts = ids.length ? await q(`select bot_id,count(*)::int as count from automation_knowledge
    where workspace_id=$1 and bot_id=any($2::uuid[]) group by bot_id`,[session.workspaceId,ids]) : []
  return json({bots:bots.map((bot:any)=>({...bot,channels:links.filter((link:any)=>link.bot_id===bot.id),knowledgeCount:counts.find((c:any)=>c.bot_id===bot.id)?.count??0})),templates:AUTOMATION_TEMPLATES})
}

export async function POST(req:Request) {
  const blocked=guard(req); if(blocked) return blocked
  const session=await getSession().catch(()=>null)
  if(!session) return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role)) return fail(403,'forbidden','Workspace owner or admin required.')
  const parsed=await parseBody(req,createSchema)
  if(!parsed.ok) return parsed.response
  const template=templateFor(parsed.data.templateCode)
  if(!template) return fail(422,'unknown_template','Choose a supported business template.')
  const created=await tx(async client=>{
    const bot=(await client.query(`insert into automation_bots(workspace_id,name,template_code,channels,instructions,created_by)
      values($1,$2,$3,$4,$5,$6) returning id,name,template_code,channels,status`,
      [session.workspaceId,parsed.data.name,template.code,parsed.data.channels,template.instructions,session.userId])).rows[0] as {id:string}
    for(const channel of parsed.data.channels) await client.query(`insert into automation_channel_links(workspace_id,bot_id,channel,status)
      values($1,$2,$3,'not_connected') on conflict(bot_id,channel) do nothing`,[session.workspaceId,bot.id,channel])
    for(const faq of template.starterFaqs) await client.query(`insert into automation_knowledge(workspace_id,bot_id,question,answer) values($1,$2,$3,$4)`,[session.workspaceId,bot.id,faq.question,faq.answer])
    return bot
  })
  return json({ok:true,bot:created},{status:201})
}

export async function PATCH(req:Request) {
  const blocked=guard(req); if(blocked) return blocked
  const session=await getSession().catch(()=>null)
  if(!session) return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role)) return fail(403,'forbidden','Workspace owner or admin required.')
  const parsed=await parseBody(req,updateSchema)
  if(!parsed.ok) return parsed.response
  const {botId,name,instructions,businessProfile,status}=parsed.data
  const current=await one<{id:string;status:string;channels:string[];business_profile:Record<string,unknown>;instructions:string}>(`select id,status,channels,business_profile,instructions from automation_bots where id=$1 and workspace_id=$2`,[botId,session.workspaceId])
  if(!current) return fail(404,'bot_not_found','Automation not found in this workspace.')
  if(status==='active') {
    const effectiveProfile=businessProfile??current.business_profile??{}
    const businessName=typeof effectiveProfile.businessName==='string'?effectiveProfile.businessName.trim():''
    if(businessName.length<2)return fail(409,'business_profile_incomplete','Add the verified business name before activation.')
    const approved=await one<{count:number}>(
      `select count(*)::int as count from automation_knowledge where workspace_id=$1 and bot_id=$2 and answer not ilike 'Please add%'`,
      [session.workspaceId,botId],
    )
    if(Number(approved?.count??0)<1)return fail(409,'verified_knowledge_required','Add at least one approved FAQ answer before activation.')
    if(!(process.env.META_WEBHOOK_VERIFY_TOKEN&&(process.env.META_APP_SECRET||process.env.META_IG_APP_SECRET)))return fail(409,'meta_webhook_not_configured','The platform owner must configure the Meta webhook verify token and app secret.')
    const links=await q<{channel:string;status:string;access_token_sealed:string|null;token_expires_at:string|null;webhook_verified_at:string|null}>(
      `select channel,status,access_token_sealed,token_expires_at,webhook_verified_at from automation_channel_links where workspace_id=$1 and bot_id=$2`,
      [session.workspaceId,botId],
    )
    const required=current.channels??[]
    const ready=required.length>0&&required.every(channel=>{
      const link=links.find(item=>item.channel===channel)
      return Boolean(link&&link.status==='connected'&&link.access_token_sealed&&(!link.token_expires_at||new Date(link.token_expires_at).getTime()>Date.now())&&link.webhook_verified_at)
    })
    if(!ready)return fail(409,'channel_activation_checks_failed','Every selected channel must be connected, have a valid token, and receive a verified test webhook before activation.')
  }
  const updated=await one(`update automation_bots set name=coalesce($3,name),instructions=coalesce($4,instructions),
    business_profile=coalesce($5::jsonb,business_profile),status=coalesce($6,status),updated_at=now()
    where id=$1 and workspace_id=$2 returning id,name,template_code,channels,business_profile,instructions,status,updated_at`,
    [botId,session.workspaceId,name??null,instructions??null,businessProfile?JSON.stringify(businessProfile):null,status??null])
  return json({ok:true,bot:updated})
}
