/**
 * A lead list is the most-leaked screen in any CRM: someone screenshots it, or a screen share runs
 * two minutes long. Full numbers are needed to dial, not to browse, so the list shows a masked
 * number and the detail view shows the real one.
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return ''
  const digits = phone.replace(/[^\d+]/g, '')
  if (digits.length < 6) return '••••'
  const head = digits.slice(0, digits.startsWith('+91') ? 5 : 2)
  const tail = digits.slice(-2)
  return `${head}${'•'.repeat(Math.max(3, digits.length - head.length - tail.length))}${tail}`
}

export const maskEmail = (email: string | null | undefined): string => {
  if (!email) return ''
  const [name, domain] = email.split('@')
  if (!domain) return '••••'
  return `${name.slice(0, 2)}${'•'.repeat(Math.max(2, name.length - 2))}@${domain}`
}
