import { z } from 'zod'
import { getSession } from '@/lib/auth'
import { one, q, tx } from '@/lib/db'
import { fail, guard, json, parseBody } from '@/lib/http'

export const dynamic='force-dynamic'
const schema=z.object({botId:z.string().uuid(),question:z.string().trim().min(2).max(500),answer:z.string().trim().min(2).max(4000)})
export async function GET(req:Request) {
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role))return fail(403,'forbidden','Workspace admin required.')
  const botId=new URL(req.url).searchParams.get('botId')??''
  if(!z.string().uuid().safeParse(botId).success)return fail(422,'invalid_bot','A valid automation is required.')
  const bot=await one('select id from automation_bots where id=$1 and workspace_id=$2',[botId,session.workspaceId])
  if(!bot)return fail(404,'bot_not_found','Automation not found in this workspace.')
  const items=await q('select id,question,answer,created_at from automation_knowledge where workspace_id=$1 and bot_id=$2 order by created_at desc',[session.workspaceId,botId])
  return json({items})
}
export async function POST(req:Request) {
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role))return fail(403,'forbidden','Workspace owner or admin required.')
  const parsed=await parseBody(req,schema);if(!parsed.ok)return parsed.response
  const result=await tx(async client=>{
    const bot=await client.query('select id from automation_bots where id=$1 and workspace_id=$2 for update',[parsed.data.botId,session.workspaceId])
    if(!bot.rows.length)return {kind:'not_found' as const}
    const count=await client.query('select count(*)::int as count from automation_knowledge where workspace_id=$1 and bot_id=$2',[session.workspaceId,parsed.data.botId])
    if(Number((count.rows[0] as {count:number}).count)>=100)return {kind:'limit' as const}
    const item=await client.query('insert into automation_knowledge(workspace_id,bot_id,question,answer) values($1,$2,$3,$4) returning id,question,answer,created_at',[session.workspaceId,parsed.data.botId,parsed.data.question,parsed.data.answer])
    return {kind:'created' as const,item:item.rows[0]}
  })
  if(result.kind==='not_found')return fail(404,'bot_not_found','Automation not found in this workspace.')
  if(result.kind==='limit')return fail(409,'knowledge_limit','A bot can have up to 100 knowledge entries in this version.')
  return json({ok:true,item:result.item},{status:201})
}
export async function DELETE(req:Request) {
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role))return fail(403,'forbidden','Workspace owner or admin required.')
  const url=new URL(req.url),botId=url.searchParams.get('botId')??'',itemId=url.searchParams.get('id')??''
  if(!z.string().uuid().safeParse(botId).success||!z.string().uuid().safeParse(itemId).success)return fail(422,'invalid_item','Bot and knowledge entry are required.')
  const removed=await one('delete from automation_knowledge where id=$1 and bot_id=$2 and workspace_id=$3 returning id',[itemId,botId,session.workspaceId])
  if(!removed)return fail(404,'item_not_found','Knowledge entry not found.')
  return json({ok:true})
}
