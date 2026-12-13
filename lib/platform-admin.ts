import { getSession } from '@/lib/auth'
import { one } from '@/lib/db'

export async function getPlatformAdmin() {
  const session = await getSession().catch(() => null)
  if (!session) return null
  const row = await one<{ role: 'super_admin' | 'support' }>(
    'select role from platform_admins where user_id = $1', [session.userId],
  )
  return row ? { userId: session.userId, email: session.email, role: row.role } : null
}
