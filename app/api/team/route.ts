import { getSession } from '@/lib/auth'
import { fail, guard, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

/** Private single-admin edition: this endpoint is intentionally read-only. */
export async function GET() {
  const session = await getSession().catch(() => null)
  if (!session) return fail(401, 'unauthorised', 'Sign in.')
  return json({
    members: [{ id: session.userId, name: session.name, email: session.email, role: 'owner' }],
    invites: [],
    you: session.userId,
    canManage: false,
    privateMode: true,
  })
}

export async function POST(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  return fail(403, 'private_mode', 'This private LEads instance has one administrator. Invitations and additional users are disabled.')
}

export async function PATCH(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  return fail(403, 'private_mode', 'Administrator roles cannot be delegated in private single-admin mode.')
}

export async function DELETE(req: Request) {
  const blocked = guard(req)
  if (blocked) return blocked
  return fail(403, 'private_mode', 'User removal is disabled in private single-admin mode.')
}
