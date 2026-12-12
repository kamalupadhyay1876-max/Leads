/**
 * Transactional email over HTTPS, no dependency.
 *
 * Two transports: Resend (RESEND_API_KEY) or any webhook you control (MAIL_WEBHOOK_URL) that
 * accepts { to, subject, text }. With neither set, sending is refused loudly — the caller decides
 * what to tell the user — and the operator still gets the link in the response so a reset is never
 * a dead end on day one.
 *
 * SMTP is deliberately not supported here: it would need a dependency I cannot test in this build.
 */
import { getAppSecret } from '@/lib/app-secrets'

export type Mail = { to: string; subject: string; text: string }

export const canSend = async () => Boolean((await getAppSecret('RESEND_API_KEY')) || process.env.RESEND_API_KEY || process.env.MAIL_WEBHOOK_URL)

export async function sendMail(mail: Mail): Promise<{ ok: boolean; via: string; error?: string }> {
  const apiKey = await getAppSecret('RESEND_API_KEY') ?? process.env.RESEND_API_KEY
  const from = await getAppSecret('MAIL_FROM') ?? process.env.MAIL_FROM ?? 'LEads <no-reply@localhost>'

  if (apiKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
      })
      if (!response.ok) return { ok: false, via: 'resend', error: (await response.text()).slice(0, 200) }
      return { ok: true, via: 'resend' }
    } catch (error) {
      return { ok: false, via: 'resend', error: String(error).slice(0, 200) }
    }
  }

  if (process.env.MAIL_WEBHOOK_URL) {
    try {
      const response = await fetch(process.env.MAIL_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: mail.to, subject: mail.subject, text: mail.text }),
      })
      if (!response.ok) return { ok: false, via: 'webhook', error: `relay answered ${response.status}` }
      return { ok: true, via: 'webhook' }
    } catch (error) {
      return { ok: false, via: 'webhook', error: String(error).slice(0, 200) }
    }
  }

  return { ok: false, via: 'none', error: 'No mail transport configured (set RESEND_API_KEY or MAIL_WEBHOOK_URL).' }
}
