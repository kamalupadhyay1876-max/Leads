/**
 * Email delivery is intentionally disabled in the free deployment.
 * Signup and account activation do not depend on email.
 * Password-reset requests remain privacy-safe and return a generic response
 * until the owner deliberately configures a delivery provider in a future release.
 */
export type Mail = { to: string; subject: string; text: string }

export const canSend = () => false

export async function sendMail(_mail: Mail): Promise<{ ok: boolean; via: string; error?: string }> {
  return { ok: false, via: 'disabled', error: 'Email delivery is disabled in this deployment.' }
}
