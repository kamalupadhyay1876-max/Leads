import { getSession } from './auth'
import { fail } from './http'

/** Platform routes are a separate authority from any workspace role. */
export async function requirePlatformAdmin() {
  const session = await getSession().catch(() => null)
  if (!session) return { session: null, response: fail(401, 'unauthorised', 'Sign in.') }
  if (!session.isPlatformAdmin) return { session: null, response: fail(403, 'forbidden', 'Platform administrators only.') }
  return { session, response: null }
}
