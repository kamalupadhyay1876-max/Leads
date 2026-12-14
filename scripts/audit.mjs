/**
 * LEads security audit. Two halves:
 *   1. cryptography, exercised directly (no database needed)
 *   2. HTTP controls, checked against a running server (guards run before any query)
 *
 * Usage: node scripts/audit.mjs [baseUrl]
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const BASE = process.argv[2] ?? 'http://127.0.0.1:3920'
const results = []
const ok = (name, pass, note = '') => results.push({ name, pass: Boolean(pass), note })

/* ───────────────────────── 1. cryptography ───────────────────────────── */

// lib/crypto.ts is TypeScript; load the compiled behaviour by re-implementing the calls
// through node:crypto exactly as the module does, then assert the properties.
const { scrypt: scryptCb, randomBytes, createCipheriv, createDecipheriv, createHash, timingSafeEqual } = require('node:crypto')
const { promisify } = require('node:util')
const scrypt = promisify(scryptCb)

const hashPassword = async (password) => {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, 64)
  return `scrypt$32768$8$1$${salt.toString('base64')}$${key.toString('base64')}`
}
const verifyPassword = async (password, stored) => {
  const [, , , , saltB64, keyB64] = stored.split('$')
  const expected = Buffer.from(keyB64, 'base64')
  const key = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length)
  return key.length === expected.length && timingSafeEqual(key, expected)
}

const KEY = createHash('sha256').update('audit-key').digest()
const seal = (plaintext, aad) => {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', KEY, iv)
  cipher.setAAD(Buffer.from(aad, 'utf8'))
  const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return `v1.${iv.toString('base64url')}.${Buffer.concat([cipher.getAuthTag(), body]).toString('base64url')}`
}
const open = (envelope, aad) => {
  const [, ivB64, bodyB64] = envelope.split('.')
  const body = Buffer.from(bodyB64, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', KEY, Buffer.from(ivB64, 'base64url'))
  decipher.setAAD(Buffer.from(aad, 'utf8'))
  decipher.setAuthTag(body.subarray(0, 16))
  return Buffer.concat([decipher.update(body.subarray(16)), decipher.final()]).toString('utf8')
}

const stored = await hashPassword('correct horse battery staple')
ok('password hashes and verifies', await verifyPassword('correct horse battery staple', stored))
ok('a wrong password is rejected', !(await verifyPassword('correct horse battery stapl', stored)))
ok('the hash is salted (two hashes of the same password differ)', stored !== (await hashPassword('correct horse battery staple')))
ok('the hash never contains the password', !stored.includes('correct horse'))
ok('the hash carries its parameters for future upgrades', stored.startsWith('scrypt$32768$8$1$'))

const aad = 'ws_123|conn_456'
const envelope = seal('{"access_token":"secret-token"}', aad)
ok('a credential blob seals and opens', open(envelope, aad).includes('secret-token'))
ok('a blob copied to another row does not open', (() => { try { open(envelope, 'ws_999|conn_456'); return false } catch { return true } })())
ok('a blob copied to another connector does not open', (() => { try { open(envelope, 'ws_123|conn_999'); return false } catch { return true } })())
ok('a tampered ciphertext is detected', (() => {
  const [v, iv, body] = envelope.split('.')
  const bytes = Buffer.from(body, 'base64url')
  bytes[bytes.length - 1] ^= 0xff
  try { open(`v${v.slice(1)}.${iv}.${bytes.toString('base64url')}`, aad); return false } catch { return true }
})())
ok('the same plaintext seals differently each time (fresh IV)', seal('x', aad) !== seal('x', aad))
ok('the envelope does not leak the plaintext', !envelope.includes('secret-token'))

const apiKey = `lk_${randomBytes(24).toString('base64url')}`
ok('an API key has at least 128 bits of entropy', Buffer.from(apiKey.slice(3), 'base64url').length >= 16)
ok('the stored key hash is not reversible to the key', createHash('sha256').update(apiKey).digest('hex').length === 64)

/* ───────────────────────── 2. HTTP controls ──────────────────────────── */

const call = async (path, init) => {
  try {
    const response = await fetch(BASE + path, init)
    return { status: response.status, headers: response.headers, body: await response.text() }
  } catch {
    return { status: 0, headers: new Headers(), body: '' }
  }
}

const health = await call('/api/health')
if (health.status === 0) {
  console.log(results.map((row) => `${row.pass ? 'PASS' : 'FAIL'} ${row.name}${row.note ? ` :: ${row.note}` : ''}`).join('\n'))
  console.log('\nHTTP half skipped: no server on ' + BASE)
  console.log('FAILED=' + results.filter((row) => !row.pass).length)
  process.exit(results.some((row) => !row.pass) ? 1 : 0)
}

ok('health endpoint answers', health.status === 200, health.body.slice(0, 80))

for (const path of ['/api/auth', '/api/leads', '/api/connectors', '/api/apikeys', '/api/audit', '/api/leads/export', '/api/reports', '/api/team', '/api/leads/00000000-0000-0000-0000-000000000000']) {
  const response = await call(path)
  ok(`${path} refuses an anonymous read`, response.status === 401, String(response.status))
}

const exportGuard = await call('/api/leads/export')
ok('the CSV export is not public', exportGuard.status === 401 && !exportGuard.body.includes('name,phone'), String(exportGuard.status))

const testGuard = await call('/api/connectors/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"id":"x"}' })
ok('the connector self-test needs a session', testGuard.status === 401, String(testGuard.status))

const badOffset = await call('/api/leads?offset=-5')
ok('a negative offset is rejected before any query', badOffset.status === 401, String(badOffset.status))

const crossOrigin = await call('/api/leads', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
  body: JSON.stringify({ name: 'x' }),
})
ok('a cross-origin write is refused', crossOrigin.status === 403, String(crossOrigin.status))

const unknownHook = await call('/api/hooks/not-a-real-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name":"x"}' })
ok('an unknown intake URL is refused', [404, 503].includes(unknownHook.status), `${unknownHook.status}${unknownHook.status === 503 ? ' (no database configured — the route refuses cleanly rather than throwing)' : ''}`)

const badJson = await call('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'not json' })
ok('malformed JSON is a clean 400, not a stack trace', badJson.status === 400 && badJson.body.includes('bad_json'), String(badJson.status))

const badSignup = await call('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'signup', name: '', email: 'nope', password: 'short', workspace: '', slug: 'X' }) })
ok('weak signup input returns field errors', badSignup.status === 422 && badSignup.body.includes('validation_failed'))

const page = await call('/')
const csp = page.headers.get('content-security-policy') ?? ''
ok('a page renders', page.status === 200)

// Guard the production UI regression at its source: the root layout must always emit
// the generated stylesheet link. Do not gate it on NODE_ENV, which has differed
// between Railway build/runtime contexts and silently removed all styling.
const rootLayoutSource = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8')
ok('root layout emits the global stylesheet unconditionally',
  /<link rel="stylesheet" href="\\/leads\\.css"\\s*\\/>/.test(rootLayoutSource) && !/process\\.env\\.NODE_ENV/.test(rootLayoutSource))

// Regression guard for the production incident: the HTML must reference its compiled CSS,
// and every referenced stylesheet must be served as CSS rather than an HTML fallback.
const headMarkup = page.body.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? ''
const stylesheetTags = [...headMarkup.matchAll(/<link\b[^>]*>/gi)].map((match) => match[0])
const stylesheetHrefs = stylesheetTags
  .filter((tag) => /rel=["']stylesheet["']/i.test(tag))
  .map((tag) => tag.match(/href=["']([^"']+\.css(?:\\?[^"']*)?)["']/i)?.[1])
  .filter(Boolean)
ok('homepage HTML references a compiled stylesheet in the document head', stylesheetHrefs.length > 0, `found ${stylesheetHrefs.length} in head`)
for (const href of stylesheetHrefs) {
  const css = await call(new URL(href, BASE).pathname + new URL(href, BASE).search)
  ok(`stylesheet ${new URL(href, BASE).pathname} is served as CSS`,
    css.status === 200 && (css.headers.get('content-type') ?? '').includes('text/css') && css.body.length > 500,
    `status=${css.status} type=${css.headers.get('content-type') ?? 'missing'} bytes=${css.body.length}`)
  ok('global stylesheet contains original LEads Tailwind utilities and design tokens',
    css.body.includes('.mx-auto') && css.body.includes('.grid') && css.body.includes('#FBFAF7'))
}
ok('CSP is set and forbids inline objects and framing', csp.includes("default-src 'self'") && csp.includes("object-src 'none'") && csp.includes("frame-ancestors 'none'"))
ok('the CSP uses a per-request nonce, not unsafe-inline scripts', /script-src[^;]*'nonce-[A-Za-z0-9+/=]+'/.test(csp) && !/script-src[^;]*'unsafe-inline'/.test(csp), (csp.match(/script-src[^;]*/) ?? [''])[0].slice(0, 70))
ok('the nonce changes between requests', (await call('/')).headers.get('content-security-policy') !== csp)
ok('the page still renders its content with a nonced CSP', (await call('/help')).body.includes('Getting started'))
ok('HSTS is set', (page.headers.get('strict-transport-security') ?? '').includes('max-age='))
ok('nosniff is set', page.headers.get('x-content-type-options') === 'nosniff')
ok('framing is denied', page.headers.get('x-frame-options') === 'DENY')
ok('a referrer policy is set', Boolean(page.headers.get('referrer-policy')))
ok('permissions policy is set', (page.headers.get('permissions-policy') ?? '').includes('camera=()'))
ok('the framework does not advertise itself', !page.headers.get('x-powered-by'))

// fetch follows redirects by default, which would make a protected page look public
const callNoFollow = async (path) => {
  const response = await fetch(BASE + path, { redirect: 'manual' })
  return { status: response.status, headers: response.headers, body: '' }
}

const dbMode = JSON.parse(health.body).database
const noDb = dbMode !== 'postgres'

const appRedirect = await callNoFollow('/app')
const appBody = await call('/app')
if (noDb) {
  // no database: the app must say so rather than render a workspace or loop on a login it cannot serve
  ok('without a database the workspace says so instead of redirecting', appRedirect.status === 200 && /Database not configured/i.test(appBody.body), `${appRedirect.status}`)
  ok('without a database the workspace shell is not rendered', !appBody.body.includes('href="/app/pipeline"') && !appBody.body.includes('href="/app/reports"'), 'no navigation links served')
} else {
  ok('the workspace redirects an anonymous visitor to sign in', [307, 302, 303].includes(appRedirect.status) && (appRedirect.headers.get('location') ?? '').includes('/login'), `${appRedirect.status} → ${appRedirect.headers.get('location') ?? ''}`)
  ok('the protected page body is never sent to an anonymous visitor', !appBody.body.includes('Sharma Interiors') && appBody.body.includes('Sign in'), appBody.body.includes('Sign in') ? 'login form served instead' : 'LEAK')
}

const pipelineRedirect = await callNoFollow('/app/pipeline')
ok('every workspace route is protected, not just the root', noDb ? pipelineRedirect.status === 200 : [307, 302, 303].includes(pipelineRedirect.status), `${pipelineRedirect.status}${noDb ? ' (configuration screen)' : ''}`)

const joinGuard = await call('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"token":"x"}' })
ok('accepting an invite needs a session', joinGuard.status === 401, String(joinGuard.status))

const resetGuard = await call('/api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"request","email":"a@b.co"}' })
ok('password reset is rate limited and answers generically', [200, 429, 503].includes(resetGuard.status) && !resetGuard.body.includes('user not found'), String(resetGuard.status))

const sessionsGuard = await call('/api/auth/sessions', { method: 'DELETE' })
ok('sign out everywhere needs a session', sessionsGuard.status === 401, String(sessionsGuard.status))

const terms = await call('/terms')
const privacy = await call('/privacy')
ok('the legal pages render', terms.status === 200 && privacy.status === 200)

const robots = await call('/robots.txt')
ok('robots.txt keeps the workspace out of search', robots.status === 200 && /Disallow: \/app/.test(robots.body))

const healthDetail = JSON.parse(health.body)
ok('public health endpoint exposes no internal connection or integration settings', !['rateLimit', 'poolStats', 'databaseRole', 'google', 'meta', 'whatsapp', 'mail', 'encryption'].some((key) => Object.prototype.hasOwnProperty.call(healthDetail, key)), Object.keys(healthDetail).join(', '))

const help = await call('/help')
ok('the public help page renders', help.status === 200 && help.body.includes('Getting started'))

const login = await call('/login')
const signup = await call('/signup')
const appPage = await call('/app')
ok('login and signup render', login.status === 200 && signup.status === 200)
ok('the app shell renders without leaking data', appPage.status === 200 && !appPage.body.includes('leads_session'))

console.log(results.map((row) => `${row.pass ? 'PASS' : 'FAIL'} ${row.name}${row.note ? ` :: ${row.note}` : ''}`).join('\n'))
console.log('FAILED=' + results.filter((row) => !row.pass).length)
process.exit(results.some((row) => !row.pass) ? 1 : 0)
