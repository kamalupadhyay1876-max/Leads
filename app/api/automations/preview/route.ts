import { getSession } from '@/lib/auth'
import { previewAutomationReply } from '@/lib/automation-runtime'
import { fail,guard,json,parseBody } from '@/lib/http'
import { z } from 'zod'

export const dynamic='force-dynamic'
const schema=z.object({botId:z.string().uuid(),message:z.string().trim().min(1).max(2000)})

export async function POST(req:Request){
  const blocked=guard(req);if(blocked)return blocked
  const session=await getSession().catch(()=>null)
  if(!session)return fail(401,'unauthorised','Sign in first.')
  if(!['owner','admin'].includes(session.role))return fail(403,'forbidden','Workspace admin required.')
  const parsed=await parseBody(req,schema);if(!parsed.ok)return parsed.response
  const reply=await previewAutomationReply(session.workspaceId,parsed.data.botId,parsed.data.message)
  if(!reply)return fail(404,'bot_not_found','Assistant not found in this workspace.')
  return json({ok:true,preview:reply.text,needsHuman:reply.needsHuman,liveMessageSent:false})
}
