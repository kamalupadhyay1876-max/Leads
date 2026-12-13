import { getIdentity } from '@/lib/auth'
import { one } from '@/lib/db'

export async function getPlatformAdmin() {
  const identity = await getIdentity().catch(() => null)
  if (!identity) return null
  const row = await one<{ role: 'super_admin' | 'support' }>(
    'select role from platform_admins where user_id = $1', [identity.userId],
  )
  return row ? { userId: identity.userId, email: identity.email, name: identity.name, role: row.role } : null
}
