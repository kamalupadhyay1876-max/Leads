import { one } from './db'

/**
 * Verification is not decoration: an unverified address can still read its own workspace, but it
 * cannot pull other people in or send money. That is the whole point of verifying it.
 */
export async function isVerified(userId: string): Promise<boolean> {
  const row = await one<{ email_verified_at: string | null }>(`select email_verified_at from users where id = $1`, [userId])
  return Boolean(row?.email_verified_at)
}

export const verifyFirstMessage = 'Confirm your email address first — the link was sent when you signed up. It takes one click.'
