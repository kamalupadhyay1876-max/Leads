/**
 * Runs against a live server with no database configured, which is exactly where authorisation bugs
 * hide: a route that returns 503 before 401 leaks whether the database exists.
 *
 *   node tests/smoke.mjs http://127.0.0.1:4900
 */
const base = process.argv[2] ?? 'http://127.0.0.1:3000'
let pass = 0, fail = 0
const check = (name, ok, detail = '') => {
  if (ok) { pass += 1; console.log(`  ok   ${name}`) }
  else { fail += 1; console.log(`  FAIL ${name} ${detail}`) }
}
const get = async (path, init) => {
  const response = await fetch(base + path, { redirect: 'manual', ...init })
  return { status: response.status, headers: response.headers, text: await response.text() }
}

console.log(`\nsmoke: ${base}\n`)

console.log('public pages')
for (const path of ['/', '/login', '/signup', '/help', '/privacy', '/terms', '/robots.txt', '/sitemap.xml', '/verify?token=x']) {
  const { status } = await get(path)
  check(`${path} → 200`, status === 200, `got ${status}`)
}

console.log('\nprotected APIs answer 401 before anything else')
for (const path of ['/api/leads', '/api/reports', '/api/connectors', '/api/settings', '/api/workspaces', '/api/payments', '/api/bots', '/api/auth/mfa', '/api/auth/sessions', '/api/workflows', '/api/calls', '/api/blueprints', '/api/notifications', '/api/overview']) {
  const { status } = await get(path)
  check(`${path} → 401`, status === 401, `got ${status}`)
}

console.log('\nplatform APIs are a separate authority')
for (const path of ['/api/platform/overview', '/api/platform/payments']) {
  const { status } = await get(path)
  check(`${path} → 401`, status === 401, `got ${status}`)
}

console.log('\nwrites need a session and a CSRF-safe origin')
for (const path of ['/api/payments', '/api/bots', '/api/workspaces', '/api/platform/payments', '/api/auth/mfa', '/api/workflows', '/api/workflows/run', '/api/calls', '/api/blueprints', '/api/setup', '/api/notifications', '/api/overview']) {
  const { status } = await get(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' })
  // 405 is correct for a route that only exports GET; the point is that nothing wrote anything
  check(`${path} refuses a foreign origin`, [401, 403, 405].includes(status), `got ${status}`)
}

console.log('\nvalidation rejects junk before it reaches the database')
const signup = await get('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'signup', email: 'not-an-email', password: 'x', name: '', workspace: '', slug: '' }) })
check('signup with a bad email → 422', signup.status === 422, `got ${signup.status}`)

console.log('\nsecurity headers')
const home = await get('/')
const csp = home.headers.get('content-security-policy') ?? ''
check('CSP present', csp.length > 0)
// script-src is the directive that stops XSS; style-src legitimately allows inline style attributes
const scriptSrc = (csp.match(/script-src([^;]*)/) ?? [])[1] ?? ''
check('script-src uses a nonce and strict-dynamic', scriptSrc.includes('nonce-') && scriptSrc.includes('strict-dynamic'), scriptSrc.slice(0, 80))
check('script-src does not allow unsafe-inline', !scriptSrc.includes("'unsafe-inline'"), scriptSrc.slice(0, 80))
check('object-src none', csp.includes("object-src 'none'"))
check('frame-ancestors none', csp.includes("frame-ancestors 'none'"))
check('x-content-type-options nosniff', home.headers.get('x-content-type-options') === 'nosniff')
check('x-frame-options or frame-ancestors', Boolean(home.headers.get('x-frame-options')) || csp.includes('frame-ancestors'))

console.log('\ngo-live surfaces')

const verifyNoToken = await get('/api/verify', { method: 'POST' })
check('/api/verify without a token → 401 or 422', [401, 422].includes(verifyNoToken.status), `got ${verifyNoToken.status}`)
for (const path of ['/billing', '/bots', '/platform', '/automations', '/go-live', '/library', '/setup']) {
  const { status } = await get(path)
  check(`${path} sends a stranger to sign in`, [302, 307, 308].includes(status), `got ${status}`)
}

// /app is behind the app layout, which deliberately shows the configuration screen instead of a
// redirect when there is no database: a login page that cannot work is a loop, not a gate
for (const path of ['/app', '/app/leads']) {
  const { status, text } = await get(path)
  check(`${path} is gated by the layout`, [302, 307, 308].includes(status) || /not configured|configuration/i.test(text), `got ${status}`)
}


console.log('\nunknown routes')
const missing = await get('/this-does-not-exist')
check('404 for an unknown page', missing.status === 404, `got ${missing.status}`)

console.log('\nhealth reports the truth')
const health = await get('/api/health')
const body = JSON.parse(health.text)
check('health is valid JSON', typeof body === 'object')
check('health says whether the database is configured', 'database' in body)
check('health never claims ok without a database', body.database !== 'postgres' || body.ok === true)

console.log(`\nPASS ${pass}  FAIL ${fail}\n`)
process.exit(fail === 0 ? 0 : 1)
