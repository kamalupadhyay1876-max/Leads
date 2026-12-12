import { getSession } from '@/lib/auth'
import { one } from '@/lib/db'
import { fail, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(422, 'bad_id', 'That is not a lead id.')

  const lead = await one(
    `select id, source, name, phone, email, company, value, stage, notes, created_at, updated_at,
            assigned_to, lost_reason, first_contact_at, connector_id, payload
       from leads where workspace_id = $1 and id = $2`,
    [session.workspaceId, id],
  )
  if (!lead) return fail(404, 'not_found', 'No lead with that id in this workspace.')
  return json({ lead })
}
