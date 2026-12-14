# Security model

Written to be checked, not admired. Each line names the control, where it lives, and how it is verified.

## Authentication

| Control | Where | Verified by |
| --- | --- | --- |
| Passwords hashed with scrypt (N=32768, r=8, p=1), 16-byte salt per user | `lib/crypto.ts` | audit: round-trip, wrong password, salted, no plaintext |
| Hash records its parameters so cost can be raised later | `lib/crypto.ts` | audit: parameter prefix present |
| Login does the same work whether or not the email exists | `app/api/auth/route.ts` | constant dummy verify on miss |
| Login failures rate limited and audited | `app/api/auth/route.ts` | IP-wide and hashed-account buckets; memory fallback unless Redis is configured |

## Sessions

- 256-bit token from `randomBytes(32)`, base64url.
- Only the SHA-256 hash is stored; the raw token never touches the database.
- Cookie: `httpOnly`, `Secure` in production, `SameSite=Lax`, path `/`.
- 12-hour idle window refreshed on use, hard-capped at 30 days absolute.
- Logout deletes the row, so the token is dead server-side.
- Every protected route calls `getSession()` itself. There is no middleware auth at all: middleware-only authorization was bypassable in Next.js (CVE-2025-29927).

## Tenant isolation

Every table has `workspace_id`. Every query takes it from `getSession()`, never from the request body, query string or headers. No route accepts a workspace id as input.

The one cross-tenant risk in a token product is a ciphertext moved between rows. The AAD is `workspaceId|connectorId`, so copying an envelope into another workspace's connector makes the GCM tag check fail and it throws instead of returning another tenant's tokens. The audit proves both directions.

## Connector credentials

- AES-256-GCM, fresh 96-bit IV per seal.
- One envelope holds access and refresh together, auth tag inside.
- AAD binds the envelope to workspace and connector.
- Never returned by any endpoint; the connections API returns metadata only.
- Decryption happens only in the path that calls the provider.
- Disconnect revokes the local connection immediately.

## CSRF and input

- `SameSite=Lax` on the session cookie.
- Every mutating handler calls `guard(req)`: an `Origin` that does not match `Host` is refused. A missing `Origin` (curl, webhooks) is allowed by design.
- Every body is parsed with Zod; failures return 422 with per-field messages and never reach SQL.
- All SQL is parameterised. No user input is interpolated anywhere in `lib/` or `app/api/`.

## Headers (security headers in `next.config.mjs`; nonce CSP in `middleware.ts`)

Strict-Transport-Security (2 years, preload), X-Content-Type-Options nosniff, X-Frame-Options DENY, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy (camera/mic/geo off), Cross-Origin-Opener-Policy, Cross-Origin-Resource-Policy, Content-Security-Policy with `object-src 'none'` and `frame-ancestors 'none'`, X-Powered-By removed.

## The known weakness

The CSP allows `'unsafe-inline'` for scripts, because Next.js injects an inline bootstrap script and without a nonce the browser blocks the app. That weakens XSS defence.

The fix, when you are ready to test it:

1. Add `middleware.ts` generating a per-request nonce with `randomBytes(16).toString('base64')`.
2. Send it on a request header; replace `'unsafe-inline'` with `'nonce-<value>'` and `'strict-dynamic'`.
3. Next picks the nonce up from the CSP request header and applies it to its own scripts.
4. Test every page. Any inline handler or `dangerouslySetInnerHTML` will break, which is the point.

Until then, XSS rests on React's escaping plus the CSP's other directives, not on the script directive.

## Deliberate omissions

- No in-memory mode. Without `DATABASE_URL` the API returns 503 rather than pretending to store leads.
- Password reset uses a 30-minute, single-use hashed token; password update and session revocation run in one transaction. Delivery still requires a configured mail transport.
- Signup fails closed when no mail transport is configured; a user/workspace is only retained after verification email delivery succeeds. Public signup responses never contain verification tokens or URLs.
- Platform-admin bootstrap is granted only after the configured admin email has completed mailbox verification; matching an email string at signup is not sufficient.
- Email-verification tokens are consumed atomically with the verified timestamp and platform-admin promotion.
- TOTP MFA and one-time recovery codes are implemented; recovery codes are consumed atomically.
- Rate limits use Redis when configured and otherwise fall back to per-process memory. The current production environment has no Redis variables, so the fallback is not globally shared across multiple app replicas.


## Outbound request controls

User-configured workflow webhooks and mail relays use the pinned HTTPS client in `lib/outbound.ts`. It accepts HTTPS on port 443 only, rejects embedded credentials and non-public DNS results, resolves all A/AAAA records and pins the socket to a validated public address, keeps TLS certificate verification enabled, never follows redirects, and bounds request size and timeouts. Slack notifications are restricted to Slack's official webhook hostnames.

Password-reset endpoints never return reset tokens in API responses. If no delivery channel is configured, no reset token is minted; if delivery fails, the token is invalidated. Rate-limit client IP selection uses Railway's overwritten `X-Real-IP` header and does not trust arbitrary `X-Forwarded-For` values.


## Railway client IP trust

For the Railway public HTTP edge, rate-limit keys use `X-Real-IP`, which Railway documents as overwritten with the visitor IP. The app deliberately does not fall back to `X-Forwarded-For`, because Railway does not guarantee a stable hop count. Private-network callers bypass edge header sanitization; keep untrusted services out of the same Railway environment and do not expose a TCP proxy on this service. This is an environment trust boundary, not a cryptographic ingress identity.

## Runtime canonical URLs

The robots and sitemap metadata routes are forced dynamic so `APP_URL` is read at runtime. This avoids baking a local development URL into static build output when production environment variables are not present at build time.


## Database access boundary (current architecture)

The app uses its own hashed-cookie session system, not Supabase Auth JWTs. The public `anon` and `authenticated` PostgREST roles have no table privileges on the application schema; the API therefore cannot be made safe by adding generic `auth.uid()` policies. RLS is enabled on the 21 application tables with no policies, which is deny-by-default for those API roles.

The Railway application currently connects with a privileged database role that bypasses RLS, so tenant isolation is enforced by server-side workspace-scoped queries and regression tests rather than database policies. Do not add `auth.uid()` policies or switch the connection role without first introducing a transaction-scoped, server-verified workspace context and testing every query path. A least-privilege runtime role plus custom-auth-compatible RLS remains a separate hardening phase.

The Supabase performance linter's 13 unindexed foreign keys were fixed with the additive migration `20261214084400_add_remaining_foreign_key_indexes.sql`. The remaining "unused index" notices are expected on an empty/new database; do not drop those indexes until production workload evidence shows they are unnecessary.
