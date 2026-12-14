import { postJsonHttps } from './outbound'

/**
 * Transactional email over HTTPS, no dependency.
 *
 * Two transports: Resend (RESEND_API_KEY) or any webhook you control (MAIL_WEBHOOK_URL) that
 * accepts { to, subject, text }. With neither set, sending is refused loudly — the caller decides
 * what to tell the user. Password-reset links are never returned by public endpoints.
 *
 * SMTP is deliberately not supported here: it would need a dependency I cannot test in this build.
 */
export type Mail = { to: string; subject: string; text: string }

export const canSend = () => Boolean(process.env.MAIL_WEBHOOK_URL || (process.env.RESEND_API_KEY && process.env.MAIL_FROM?.trim()))

export async function sendMail(mail: Mail): Promise<{ ok: boolean; via: string; error?: string }> {
  const from = process.env.MAIL_FROM?.trim() ?? ''

  if (process.env.RESEND_API_KEY) {
    if (!from) return { ok: false, via: 'resend', error: 'MAIL_FROM must be a verified sender address.' }
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(from ? { from } : {}), to: [mail.to], subject: mail.subject, text: mail.text }),
        signal: AbortSignal.timeout(10_000),
      })
      if (!response.ok) return { ok: false, via: 'resend', error: (await response.text()).slice(0, 200) }
      return { ok: true, via: 'resend' }
    } catch (error) {
      return { ok: false, via: 'resend', error: String(error).slice(0, 200) }
    }
  }

  if (process.env.MAIL_WEBHOOK_URL) {
    try {
      const response = await postJsonHttps(process.env.MAIL_WEBHOOK_URL, { from, to: mail.to, subject: mail.subject, text: mail.text })
      if (!response.ok) return { ok: false, via: 'webhook', error: `relay answered ${response.status}` }
      return { ok: true, via: 'webhook' }
    } catch (error) {
      return { ok: false, via: 'webhook', error: String(error).slice(0, 200) }
    }
  }

  return { ok: false, via: 'none', error: 'No mail transport configured (set RESEND_API_KEY or MAIL_WEBHOOK_URL).' }
}
