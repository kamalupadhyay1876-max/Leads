# Security model

Written to be checked, not admired. Each line names the control, where it lives, and how it is verified.

## Authentication

| Control | Where | Verified by |
| --- | --- | --- |
| Passwords hashed with scrypt (N=32768, r=8, p=1), 16-byte salt per user | `lib/crypto.ts` | audit: round-trip, wrong password, salted, no plaintext |
| Hash records its parameters so cost can be raised later | `lib/crypto.ts` | audit: parameter prefix present |
| Login does the same work whether or not the email exists | `app/api/auth/route.ts` | constant dummy verify on miss |
| Login failures rate limited and audited | `app/api/auth/route.ts` | 10 per 10 min per IP |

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

## Headers (set on every response in `next.config.mjs` and `middleware.ts`)

Strict-Transport-Security (2 years, preload), X-Content-Type-Options nosniff, X-Frame-Options DENY, Referrer-Policy strict-origin-when-cross-origin, Permissions-Policy (camera/mic/geo off), Cross-Origin-Opener-Policy, Cross-Origin-Resource-Policy, Content-Security-Policy with `object-src 'none'` and `frame-ancestors 'none'`, X-Powered-By removed.

## Content Security Policy

`middleware.ts` generates a fresh nonce for each request and sends a nonce-based CSP with
`strict-dynamic`. Production `script-src` does not allow `unsafe-inline`; development additionally
allows `unsafe-eval` for the Next.js dev runtime. `style-src` still allows `unsafe-inline` because
runtime style attributes are used. The HTTP audit checks that the nonce changes between requests
and that pages still render.

## Database transport and exposure

Remote Postgres connections verify TLS certificates (`rejectUnauthorized: true`); localhost
connections use the local transport. The application uses the Postgres connection directly rather
than Supabase Auth or the Supabase client SDK. Every application table in the `public` schema has Row Level Security enabled and no policies for
`anon` or `authenticated`. This intentionally denies direct Data API reads and writes: the app uses
its own server-side session model and a trusted database-owner connection. Keep `DATABASE_URL` private,
never expose database credentials or a service-role key in browser code, and do not add public policies
without redesigning authorization around Supabase Auth and workspace ownership.

## Deliberate omissions

- No in-memory mode. Without `DATABASE_URL` the API returns 503 rather than pretending to store leads.
- Password reset is implemented with a single-use hashed token, a 30-minute expiry, generic request responses, and session revocation. Configure a mail transport for delivery.
- No 2FA yet. The schema has room (`users.disabled_at`, session metadata); the UI does not.
- Rate limits use Redis when `REDIS_URL` is configured; otherwise they are per process. On multi-instance production, configure Redis and `REDIS_TOKEN` as required by the provider.
