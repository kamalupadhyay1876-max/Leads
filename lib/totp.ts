import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * TOTP (RFC 6238), implemented here rather than pulled in, because a dependency that silently
 * changes its window or its algorithm is a security regression nobody notices.
 *
 * SHA-1, 6 digits, 30-second step, one step of drift either way — what every authenticator app
 * expects. The secret is base32 and never leaves the server except once, in the setup URI.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function generateSecret(bytes = 20): string {
  const buffer = randomBytes(bytes)
  let bits = ''
  for (const byte of buffer) bits += byte.toString(2).padStart(8, '0')
  let secret = ''
  for (let index = 0; index + 5 <= bits.length; index += 5) {
    secret += ALPHABET[parseInt(bits.slice(index, index + 5), 2)]
  }
  return secret
}

export function base32Decode(secret: string): Buffer {
  const clean = secret.replace(/=+$/, '').toUpperCase().replace(/\s/g, '')
  let bits = ''
  for (const char of clean) {
    const value = ALPHABET.indexOf(char)
    if (value === -1) continue
    bits += value.toString(2).padStart(5, '0')
  }
  const bytes: number[] = []
  for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(parseInt(bits.slice(index, index + 8), 2))
  return Buffer.from(bytes)
}

const hotp = (secret: string, counter: number, digits = 6): string => {
  const buffer = Buffer.alloc(8)
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0)
  buffer.writeUInt32BE(counter % 2 ** 32, 4)
  const digest = createHmac('sha1', base32Decode(secret)).update(buffer).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const binary = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3]
  return String(binary % 10 ** digits).padStart(digits, '0')
}

/** Accepts the current step and one either side, so a slightly slow clock still works. */
export function verifyTotp(secret: string, code: string, window = 1): boolean {
  const clean = (code ?? '').replace(/\D/g, '')
  if (clean.length !== 6) return false
  const counter = Math.floor(Date.now() / 30_000)
  for (let drift = -window; drift <= window; drift += 1) {
    const expected = hotp(secret, counter + drift)
    const a = Buffer.from(expected)
    const b = Buffer.from(clean)
    if (a.length === b.length && timingSafeEqual(a, b)) return true
  }
  return false
}

/** The URI an authenticator app reads. */
export function otpauthUri(secret: string, email: string, issuer = 'LEads'): string {
  const label = encodeURIComponent(`${issuer}:${email}`)
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' })
  return `otpauth://totp/${label}?${params.toString()}`
}

/** One-time codes for a lost phone. Stored hashed, shown once. */
export function recoveryCodes(count = 8): string[] {
  return Array.from({ length: count }, () => randomBytes(5).toString('hex').toUpperCase().match(/.{5}/g)!.join('-'))
}
