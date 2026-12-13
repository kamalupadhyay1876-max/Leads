import { getSession } from '@/lib/auth'
import { q } from '@/lib/db'
import { fail, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  if (!['owner', 'admin'].includes(session.role)) return fail(403, 'forbidden', 'Workspace admin required.')
  const rows = await q(
    `select actor, action, target, ip, created_at from audit_log where workspace_id = $1 order by created_at desc limit 100`,
    [session.workspaceId],
  )
  return json({ items: rows })
}
