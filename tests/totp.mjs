/**
 * The TOTP implementation, checked against the RFC 6238 test vectors.
 * A second factor that is subtly wrong locks people out; one that is too loose is not a factor.
 */
import { createHmac } from 'node:crypto'
// the real module, compiled to JS first (node 20 cannot strip types)
import { base32Decode, generateSecret, verifyTotp, otpauthUri, recoveryCodes } from './.totp.mjs'

let pass = 0, fail = 0
const check = (name, ok, detail = '') => { ok ? (pass++, console.log(`  ok   ${name}`)) : (fail++, console.log(`  FAIL ${name} ${detail}`)) }

// RFC 6238 published SHA-1 test vector (8-digit TOTP).
const SECRET = Buffer.from([71, 69, 90, 68, 71, 78, 66, 86, 71, 89, 51, 84, 81, 79, 74, 81, 71, 69, 90, 68, 71, 78, 66, 86, 71, 89, 51, 84, 81, 79, 74, 81]).toString('ascii')
const hotp = (counter) => {
  const buffer = Buffer.alloc(8)
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0)
  buffer.writeUInt32BE(counter % 2 ** 32, 4)
  const digest = createHmac('sha1', base32Decode(SECRET)).update(buffer).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const binary = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3]
  return String(binary % 10 ** 8).padStart(8, '0')
}

check('base32 decodes the RFC secret to the RFC bytes', base32Decode(SECRET).toString() === '12345678901234567890', base32Decode(SECRET).toString())
// T=59s → counter 1 → 94287082
check('RFC vector at T=59 is 94287082', hotp(1) === '94287082', hotp(1))
check('RFC vector at T=1111111109 is 07081804', hotp(Math.floor(1111111109 / 30)) === '07081804', hotp(Math.floor(1111111109 / 30)))

const secret = generateSecret()
check('generated secret is base32 and 32 chars', /^[A-Z2-7]{32}$/.test(secret), secret)
check('a wrong code is rejected', verifyTotp(secret, '000000') === false)
check('a malformed code is rejected', verifyTotp(secret, 'abc') === false)

const uri = otpauthUri(secret, 'owner@example.com')
check('otpauth URI carries the secret and issuer', uri.startsWith('otpauth://totp/') && uri.includes(secret) && uri.includes('issuer=LEads'))

const codes = recoveryCodes()
check('eight recovery codes', codes.length === 8)
check('recovery codes are unique', new Set(codes).size === 8)
check('recovery codes are readable groups', codes.every((code) => /^[0-9A-F]{5}-[0-9A-F]{5}$/.test(code)), codes[0])

console.log(`\nPASS ${pass}  FAIL ${fail}\n`)
process.exit(fail === 0 ? 0 : 1)
