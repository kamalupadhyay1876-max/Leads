import { getSession } from '@/lib/auth'
import { fail, guard } from '@/lib/http'

export const dynamic = 'force-dynamic'

/** Invite acceptance is deliberately disabled for the private single-admin edition. */
export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in first.')
  return fail(403, 'private_mode', 'Invitations and workspace joining are disabled for this private LEads instance.')
}
