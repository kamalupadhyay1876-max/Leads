/**
 * The six layers, checked against the source rather than asserted in a doc.
 * A checklist nobody runs is a wish; this one fails the build.
 */
import fs from 'node:fs'
import path from 'node:path'

let pass = 0, fail = 0
const check = (name, ok, detail = '') => { ok ? (pass++, console.log(`  ok   ${name}`)) : (fail++, console.log(`  FAIL ${name} ${detail}`)) }
const read = (file) => fs.readFileSync(file, 'utf8')
const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) { if (!['node_modules', '.next'].includes(entry.name)) walk(full, out) }
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}
const files = [...walk('app'), ...walk('lib'), ...walk('components')]

console.log('\n1 · credentials never live in the code')
const secretPattern = /(SECRET|TOKEN|PASSWORD|API_KEY|DATABASE_URL)\s*[:=]\s*['"][A-Za-z0-9_\-+/=]{16,}['"]/i
const hardcoded = files.filter((file) => secretPattern.test(read(file)))
check('no long literal assigned to a secret-looking name', hardcoded.length === 0, hardcoded.join(', '))
check('.gitignore excludes .env', read('.gitignore').split('\n').some((line) => line.trim() === '.env'))
check('.env.example ships without real values', !secretPattern.test(read('.env.example')))
check('provider secrets are read through the vault or env', read('lib/settings.ts').includes('process.env[key]'))

console.log('\n2 · passwords are hashed, never stored')
const crypto = read('lib/crypto.ts')
check('passwords use scrypt (memory-hard)', crypto.includes('scrypt'))
check('a per-user salt is generated', crypto.includes('randomBytes'))
check('comparison is constant time', crypto.includes('timingSafeEqual'))

check('leftover public diagnostic probe is absent', !fs.existsSync('public/route-probe.txt'))
check('first-party favicon is present and wired into metadata', fs.existsSync('public/favicon.svg') && read('app/layout.tsx').includes("icons: { icon: '/favicon.svg' }"))
check('security docs disclose that the privileged runtime DB role bypasses RLS', read('docs/security.md').includes('bypasses RLS'))
check('production docs require a restore drill, not just backups', read('docs/production.md').includes('Perform a restore into a separate database'))

check('runtime database prefers the restricted URL when configured', read('lib/db.ts').includes('DATABASE_URL_LEAST_PRIVILEGE || process.env.DATABASE_URL'))
check('environment validation accepts the restricted DB URL without legacy URL', read('lib/env.ts').includes("process.env.DATABASE_URL_LEAST_PRIVILEGE ? 'DATABASE_URL_LEAST_PRIVILEGE' : 'DATABASE_URL'"))
check('restricted database URL blocks privileged runtime roles and destructive DDL', read('lib/db.ts').includes('session_role.rolcreaterole') && read('lib/db.ts').includes('active_role.rolcreatedb') && read('lib/db.ts').includes('active_role.rolbypassrls') && read('lib/db.ts').includes('active_create_schema') && read('lib/db.ts').includes('active_truncate_leads'))
check('restricted database URL requires externally managed schema', read('lib/db.ts').includes('DATABASE_URL_LEAST_PRIVILEGE requires SCHEMA_MANAGED_EXTERNALLY=true'))
check('all rate limiting uses the shared fail-closed limiter', !read('lib/http.ts').includes('export function rateLimit(') && read('lib/ratelimit.ts').includes('if (!result) return { ok: false'))
check('OAuth callbacks use the shared rate limiter', read('app/api/oauth/[provider]/route.ts').includes("limit(`oauth:${ip}`"))
check('API key creation is rate limited', read('app/api/apikeys/route.ts').includes("limit(`apikey-create:${session.userId}`"))
check('invite acceptance is rate limited', read('app/api/join/route.ts').includes("limit(`invite-accept:${session.userId}`"))
check('bot provisioning is rate limited', read('app/api/bots/route.ts').includes("limit(`bot-provision:${session.workspaceId}`"))
check('OAuth token exchange uses provider-specific secure transport', read('app/api/oauth/[provider]/route.ts').includes('exchangeOAuthCode') && read('lib/oauth.ts').includes("method: 'POST'") && read('lib/oauth.ts').includes("method: 'GET'"))
check('OAuth token persistence is atomic', read('app/api/oauth/[provider]/route.ts').includes('const connector = await tx('))
check('Meta app secret is not sent in a URL', !read('app/api/bots/route.ts').includes('access_token=${appId}|') && read('app/api/bots/route.ts').includes('Authorization: `Bearer ${appId}|${appSecret}`'))
check('Meta webhook subscription requests have a timeout', read('lib/meta-provision.ts').includes('AbortSignal.timeout(10_000)'))
check('Meta app IDs are validated before building Graph API paths', read('lib/meta-provision.ts').includes('/^\\d{5,30}$/'))
check('Meta webhook callbacks must be public HTTPS URLs', read('lib/meta-provision.ts').includes('validatePublicHttpsUrl(input.callbackUrl)'))
check('Meta provider responses are size-bounded', read('lib/meta-provision.ts').includes("Buffer.byteLength(raw, 'utf8') > 16 * 1024"))
check('API key labels are schema-validated', read('app/api/apikeys/route.ts').includes('z.object({ label: z.string().trim().min(1).max(40).optional() })'))
check('invite token type and length are validated', read('app/api/join/route.ts').includes('body.token.length > 200'))
check('OAuth exchange regression tests are part of npm test', read('package.json').includes('test:oauth'))
check('Meta Graph API calls use current v27.0 endpoints', ['lib/connectors.ts', 'lib/meta-provision.ts', 'app/api/bots/route.ts', 'app/api/bots/webhook/[workspaceId]/route.ts'].every((file) => read(file).includes('v27.0')))
check('legacy favicon.ico requests redirect to the first-party SVG', fs.existsSync('app/favicon.ico/route.ts') && read('app/favicon.ico/route.ts').includes('Response.redirect'))
check('expired Meta Graph API versions are absent from runtime connectors', !['lib/connectors.ts', 'lib/meta-provision.ts', 'app/api/bots/route.ts', 'app/api/bots/webhook/[workspaceId]/route.ts'].some((file) => read(file).includes('v20.0') || read(file).includes('v21.0')))

check('local database backups prefer the restricted runtime URL', read('scripts/backup.mjs').includes('DATABASE_URL_LEAST_PRIVILEGE || process.env.DATABASE_URL'))
check('local backup files and directory are private', read('scripts/backup.mjs').includes('process.umask(0o077)') && read('scripts/backup.mjs').includes('fs.chmod(file, 0o600)') && read('scripts/backup.mjs').includes('fs.chmod(dir, 0o700)'))
check('local backups require verified TLS by default', read('scripts/backup.mjs').includes("PGSSLMODE: sslRejectUnauthorized ? 'verify-full' : 'require'"))
check('scheduled backups stay disabled until owner configures secrets', read('.github/workflows/backup.yml').includes("vars.BACKUP_ENABLED == 'true'"))
check('scheduled backup workflow uses PostgreSQL 17 and private R2', read('.github/workflows/backup.yml').includes('postgres:17-alpine') && read('.github/workflows/backup.yml').includes('r2.cloudflarestorage.com'))
check('restricted runtime database roles can be recreated after restore', read('db/roles/production-runtime.sql').includes('CREATE ROLE leads_runtime NOLOGIN NOINHERIT BYPASSRLS') && read('db/roles/production-runtime.sql').includes('ALTER ROLE leads_runtime_login SET role = \'leads_runtime\''))
check('scheduled backup verifies the remote copy and does not publish artifacts', read('.github/workflows/backup.yml').includes('cmp "$source_file" "$remote_file"') && !read('.github/workflows/backup.yml').includes('upload-artifact'))
check('backup containers run as the runner UID, not root', read('.github/workflows/backup.yml').includes('--user "$(id -u):$(id -g)"'))
check('backup workflow requires a database CA certificate', read('.github/workflows/backup.yml').includes('DATABASE_CA_CERT_BASE64'))
check('privacy notice matches operator-managed Supabase storage', read('app/privacy/page.tsx').includes('Supabase-managed PostgreSQL') && !read('app/privacy/page.tsx').includes('database you point us at'))
check('privacy notice does not claim self-service workspace deletion', !read('app/privacy/page.tsx').includes('whole workspace from the dashboard'))
check('terms do not claim customers manage the production database', !read('app/terms/page.tsx').includes('your own Postgres instance'))
check('terms disclose that off-site backups are not active until configured', read('app/terms/page.tsx').includes('Off-site backups are not active yet'))
check('CI uses Node 24 and immutable SHA-pinned first-party actions', read('.github/workflows/ci.yml').includes('node-version: 24') && read('.github/workflows/ci.yml').includes('actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1') && read('.github/workflows/ci.yml').includes('actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce'))
check('duplicate and one-time cleanup workflows are removed', !fs.existsSync('.github/workflows/expand-project.yml') && !fs.existsSync('.github/workflows/cleanup-stale.yml'))
check('mobile ZIP extraction is manual-only and opens a reviewed PR', read('.github/workflows/extract-upload.yml').includes('workflow_dispatch:') && !read('.github/workflows/extract-upload.yml').includes('  push:') && read('.github/workflows/extract-upload.yml').includes('gh pr create') && read('.github/workflows/extract-upload.yml').includes('Unsafe archive path rejected'))
check('homepage gates new-workspace CTA on verified email transport', read('app/page.tsx').includes('const signupAvailable = canSend()') && read('app/page.tsx').includes('Pilot signups paused') && !read('app/page.tsx').includes('built to run on your own Postgres'))
check('signup page hides registration form when email is unavailable or registration is locked', read('app/signup/page.tsx').includes('if (locked || !emailAvailable)') && read('app/signup/page.tsx').includes('Signups are paused') && read('app/signup/page.tsx').includes('<AuthForm mode="signup" />'))
console.log('\n3 · database')
check('no string-built SQL with interpolated user input', !files.some((file) => /query\(\s*`[^`]*\$\{(?!filters|sets|order|values)/.test(read(file))))
check('public health endpoint does not disclose database role metadata', !read('app/api/health/route.ts').includes('rolsuper'))
check('database connection failures are logged with safe diagnostics', read('lib/db.ts').includes('databaseErrorSummary') && read('app/api/health/route.ts').includes('[health] database probe failed'))
check('JSON request bodies are bounded before parsing', read('lib/http.ts').includes('MAX_JSON_BODY_BYTES = 256 * 1024') && read('lib/http.ts').includes('reader.read()'))
check('API routes do not use unbounded request.json parsing', !walk('app/api').some((file) => /req\.json\(\)/.test(read(file))))
check('public webhook JSON, form and text bodies are byte-bounded', read('app/api/hooks/[key]/route.ts').includes('readJsonObject(req)') && read('app/api/hooks/[key]/route.ts').includes('readFormData(req)') && read('app/api/hooks/[key]/route.ts').includes('readTextBody(req)') && read('app/api/bots/webhook/[workspaceId]/route.ts').includes('readTextBody(req)'))
check('Redis rate limits use atomic EVAL and fail closed on Redis outages', read('lib/ratelimit.ts').includes("JSON.stringify(['EVAL'") && read('lib/ratelimit.ts').includes('if (!result) return { ok: false'))
check('in-memory rate-limit maps prune expired keys and enforce a hard cap', read('lib/ratelimit.ts').includes('memory.size >= 50_000'))
check('TOTP secrets are encrypted at rest with user-bound AES-GCM AAD', read('app/api/auth/mfa/route.ts').includes('seal(secret, `totp|${session.userId}`)') && read('app/api/auth/route.ts').includes('open(storedSecret, `totp|${user.id}`)'))
check('Resend signup requires a verified sender and has a request timeout', read('lib/mailer.ts').includes('MAIL_FROM?.trim()') && read('lib/mailer.ts').includes('AbortSignal.timeout(10_000)'))
check('CSV export neutralizes spreadsheet formula injection', read('app/api/leads/export/route.ts').includes('^[\\u0000-\\u0020]*[=+@-]'))
check('CSV imports cannot attach another workspace connector', read('app/api/import/route.ts').includes('where id = $1 and workspace_id = $2'))
check('workspace setup uses bounded schema-validated JSON and safe errors', read('app/api/setup/route.ts').includes('parseBody(req, setupSchema)') && read('app/api/setup/route.ts').includes('export const POST = safe(postSetup)'))
check('unverified email cannot authenticate or use an existing session', read('lib/auth.ts').includes('!row.email_verified_at') && read('app/api/auth/route.ts').includes("if (!user.email_verified_at) return fail(403, 'email_not_verified'"))
check('signup never returns email-verification tokens or creates accounts without mail delivery', !read('app/api/auth/route.ts').includes('verifyUrl, mailError') && read('app/api/auth/route.ts').includes("if (!canSend())") && read('app/api/auth/route.ts').includes('delete from users where id = $1'))
check('platform admin bootstrap requires successful email verification', !read('app/api/auth/route.ts').includes('set is_platform_admin = true') && read('app/api/verify/route.ts').includes('PLATFORM_ADMIN_EMAIL') && read('app/api/verify/route.ts').includes('email_verified_at is not null'))
check('email verification token is consumed atomically and rate limited', read('app/api/verify/route.ts').includes('update email_verifications set used_at = now()') && read('app/api/verify/route.ts').includes('returning user_id') && read('app/api/verify/route.ts').includes('limit('))
check('public health endpoint exposes no internal route probe', !read('app/api/health/route.ts').includes('loginRoute') && !read('app/api/health/route.ts').includes('127.0.0.1') && read('app/api/health/route.ts').includes("{ headers: { 'Cache-Control': 'no-store' } }"))
check('password reset never returns a token to unauthenticated callers', !read('app/api/auth/reset/route.ts').includes('operatorNote') && !read('app/api/auth/reset/route.ts').includes('Link: ${link}'))
check('generic webhooks use pinned public HTTPS egress', read('lib/orchestrator.ts').includes('postJsonHttps(action.url') && read('lib/outbound.ts').includes('lookup(hostname'))
check('Slack webhooks are restricted to official endpoints', read('lib/orchestrator.ts').includes("allowedHosts: ['hooks.slack.com', 'hooks.slack-gov.com']"))
check('rate limiting uses Railway edge-overwritten X-Real-IP without an untrusted XFF fallback', read('lib/http.ts').includes("req.headers.get('x-real-ip')") && !read('lib/http.ts').includes('x-forwarded-for'))
check('robots.txt and sitemap.xml read APP_URL at runtime, not a build-time localhost fallback', read('app/robots.ts').includes("export const dynamic = 'force-dynamic'") && read('app/sitemap.ts').includes("export const dynamic = 'force-dynamic'"))
check('MFA recovery codes are consumed atomically', read('app/api/auth/route.ts').includes('update recovery_codes set used_at = now()') && read('app/api/auth/route.ts').includes('returning id'))
check('auth routes use a JSON-safe exception boundary', read('app/api/auth/route.ts').includes('export const POST = safe(postAuth)') && read('app/api/auth/route.ts').includes('export const GET = safe(getAuth)'))
check('login attempts are rate limited by both IP and hashed account identity', read('app/api/auth/route.ts').includes('auth-ip:') && read('app/api/auth/route.ts').includes('auth-account:${hashToken(body.email)}'))
check('login accepts a canonical APP_URL origin behind a rewritten proxy host', read('lib/http.ts').includes('new URL(appUrl).origin'))
check('workspace layout is path-scoped and never redirects public routes', read('app/app/layout.tsx').includes("if (originalPath !== '/app' && !originalPath.startsWith('/app/')) return children"))
check('protected Today page cannot redirect a public URL to login', read('app/app/page.tsx').includes("if (originalPath !== '/app' && !originalPath.startsWith('/app/')) return <Home />") && read('app/app/page.tsx').includes("import Home from '../page'"))
check('workspace auth distinguishes database failure from a missing session', read('app/app/layout.tsx').includes("select 1 as ok") && read('app/app/layout.tsx').includes('Database temporarily unavailable'))
check('login page redirects an already-authenticated user only after session verification', read('app/login/page.tsx').includes('session = await getSession()') && read('app/login/page.tsx').includes("if (session) redirect('/app')") && read('app/login/page.tsx').indexOf("if (session) redirect('/app')") > read('app/login/page.tsx').indexOf('catch (error)'))
check('password reset token consumption, password update and session revocation share one transaction', read('app/api/auth/reset/route.ts').includes('const reset = await tx(') && read('app/api/auth/reset/route.ts').includes('update password_resets set used_at = now()') && read('app/api/auth/reset/route.ts').includes('delete from sessions where user_id = $1'))
check('a backup script exists', fs.existsSync('scripts/backup.mjs'))
check('the backup verifies the dump it wrote', read('scripts/backup.mjs').includes('pg_restore'))

console.log('\n4 · api and headers')
check('rate limiting is applied to auth', read('app/api/auth/route.ts').includes('limit('))
check('input is validated with a schema', read('lib/validate.ts').includes('z.object'))
check('CSP is set', read('middleware.ts').includes('content-security-policy'))
// skip the comment that also mentions script-src
const scriptSrcLine = read('middleware.ts').split('\n')
  .find((line) => line.includes('script-src') && !line.trim().startsWith('*') && !line.trim().startsWith('//')) ?? ''
check('CSP script-src has no unsafe-inline', scriptSrcLine.length > 0 && !scriptSrcLine.includes('unsafe-inline'), scriptSrcLine.trim())
check('CSP script-src uses a nonce', scriptSrcLine.includes('nonce-'))
check('insecure-request upgrade is enabled only for HTTPS canonical deployments', read('middleware.ts').includes('requireHttpsUpgrade') && read('middleware.ts').includes("protocol === 'https:'"))
const headersSource = read('middleware.ts') + read('next.config.mjs')
check('nosniff is set', headersSource.includes('nosniff'))
check('frame-ancestors is set', headersSource.includes('frame-ancestors'))
check('HSTS is set', headersSource.includes('Strict-Transport-Security'))
check('sessions expire', read('lib/auth.ts').includes('expires_at'))

console.log('\n5 · lead data')
check('phone numbers are masked in lists', fs.existsSync('lib/privacy.ts') && read('components/workspace.tsx').includes('maskPhone'))
check('the inbox is not reachable without a session', read('app/app/layout.tsx').includes('getSession'))

console.log('\n6 · deployment')
check('production start does not run in debug', !read('package.json').includes('debug'))
check('MFA is available for the account that matters', fs.existsSync('app/api/auth/mfa/route.ts'))
check('the platform console is a separate authority', read('lib/platform.ts').includes('isPlatformAdmin'))

console.log(`\nPASS ${pass}  FAIL ${fail}\n`)
process.exit(fail === 0 ? 0 : 1)
