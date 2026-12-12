import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>

/* ── passwords: scrypt, per-user salt, constant-time compare ───────────── */

const SCRYPT = { N: 2 ** 15, r: 8, p: 1, keylen: 64 }

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, SCRYPT.keylen)
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const [, , r, p, saltB64, keyB64] = parts
  const salt = Buffer.from(saltB64, 'base64')
  const expected = Buffer.from(keyB64, 'base64')
  const key = await scrypt(password, salt, expected.length)
  return key.length === expected.length && timingSafeEqual(key, expected)
}

/* ── opaque tokens: 256 bits of CSPRNG, only the hash is stored ────────── */

export const newToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/* ── connector secrets: AES-256-GCM, AAD bound to the row ──────────────── */

const KEY = (() => {
  const raw = process.env.ENCRYPTION_KEY ?? ''
  if (!raw) return null
  const buffer = Buffer.from(raw, 'base64')
  return buffer.length === 32 ? buffer : createHash('sha256').update(raw).digest()
})()

export const encryptionReady = () => Boolean(KEY)

/**
 * Seal a credential blob. The AAD is `workspaceId|connectorId`, so a ciphertext lifted into
 * another workspace or another connector row fails to open instead of silently decrypting.
 * Format: v1.<iv>.<tag+ciphertext>, both base64.
 */
export function seal(plaintext: string, aad: string): string {
  if (!KEY) throw new Error('ENCRYPTION_KEY is not set')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', KEY, iv)
  cipher.setAAD(Buffer.from(aad, 'utf8'))
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1.${iv.toString('base64url')}.${Buffer.concat([tag, body]).toString('base64url')}`
}

export function open(envelope: string, aad: string): string {
  if (!KEY) throw new Error('ENCRYPTION_KEY is not set')
  const [version, ivB64, bodyB64] = envelope.split('.')
  if (version !== 'v1' || !ivB64 || !bodyB64) throw new Error('malformed envelope')
  const iv = Buffer.from(ivB64, 'base64url')
  const body = Buffer.from(bodyB64, 'base64url')
  const tag = body.subarray(0, 16)
  const ciphertext = body.subarray(16)
  const decipher = createDecipheriv('aes-256-gcm', KEY, iv)
  decipher.setAAD(Buffer.from(aad, 'utf8'))
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

/* ── workspace API keys: shown once, stored as a hash ──────────────────── */

export const newApiKey = () => `lk_${randomBytes(24).toString('base64url')}`
export const apiKeyPrefix = (key: string) => key.slice(0, 11)
export const timingSafeEqualStr = (a: string, b: string) => {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}
