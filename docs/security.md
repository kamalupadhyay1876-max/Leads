# Security model

This document describes the current controls and their boundaries. Passing automated tests is evidence for the tested cases, not proof that the application is vulnerability-free.

## Authentication and sessions

- Passwords use scrypt with a per-user salt.
- Login uses a dummy password verification for unknown accounts to reduce account-enumeration timing differences.
- Login, verification, reset and sensitive endpoints are rate-limited.
- Signup requires an available email transport and sends a mailbox-verification link. Login refuses unverified users.
- Verification tokens are hashed at rest, single-use and expire after 24 hours.
- Password-reset tokens are hashed, single-use and expire after 30 minutes. Public responses do not reveal whether an account exists or return reset tokens.
- A successful password reset changes the password and revokes existing sessions atomically.
- Session cookies are HttpOnly, Secure in production and SameSite=Lax. Session tokens are opaque random values; only their hashes are stored.
- TOTP MFA and one-time recovery codes are implemented. TOTP secrets are encrypted at rest with user-bound authenticated encryption.

## Tenant isolation — critical boundary

The application uses its own hashed-cookie session system, not Supabase Auth JWTs. Workspace context must be taken from the authenticated server-side session, never trusted from request bodies, query strings or arbitrary headers.

The 2026-12-14 production audit found that the existing Railway database login was the Supabase `postgres` role: not a PostgreSQL superuser, but it had `BYPASSRLS`, `CREATEROLE` and `CREATEDB`. A restricted role pair has now been provisioned in Supabase: `leads_runtime` (NOLOGIN, BYPASSRLS, DML on public tables/sequences, no schema CREATE) and `leads_runtime_login` (LOGIN, NOINHERIT, default role `leads_runtime`, no role/database creation). Its table grants, membership, default role and lack of TRUNCATE/schema CREATE were verified. **The login role has no password yet and Railway has not been switched**; production still uses the legacy `DATABASE_URL` until the owner sets a password and configures `DATABASE_URL_LEAST_PRIVILEGE`.

When configured, `lib/db.ts` prefers `DATABASE_URL_LEAST_PRIVILEGE` and verifies both session and active role cannot be superuser/create roles/create databases, while the active role must retain BYPASSRLS for the custom-auth/no-policy model. If the check fails, application queries are blocked. Keep `SCHEMA_MANAGED_EXTERNALLY=true` because the runtime role must not perform DDL.

RLS is enabled on the 21 application tables with no policies. Public `anon` and `authenticated` PostgREST roles have no application-table privileges. The Railway application connects with a privileged database role that bypasses RLS. Therefore RLS is not the control enforcing tenant isolation for application requests: server-side workspace-scoped queries and regression tests are.

Do not add generic `auth.uid()` policies or change the runtime database role without designing a transaction-scoped, server-verified workspace context and testing every query path. A least-privilege runtime role with custom-auth-compatible RLS is a separate hardening project.

## OAuth and provider credentials

- Google authorization-code exchange uses a form-urlencoded POST body; client secrets and codes are not placed in the token endpoint URL.
- Meta's documented Graph OAuth code exchange uses its versioned GET endpoint and query parameters. Treat provider-side URL logging as a residual constraint; never log or persist the full outbound URL in LEads.
- Meta app-credential validation sends the app access token in an Authorization bearer header, not in the URL. Meta webhook subscription requests have a strict timeout and no redirects.
- OAuth callback attempts are rate-limited, provider errors clear state cookies, token responses are bounded and validated, and connector plus encrypted-token rows are committed in one database transaction.
- Meta Graph API requests use v27.0 (current at this review); re-check the official changelog before future version upgrades.

## Connector credentials and cryptography

- Connector credentials use AES-256-GCM with fresh IVs and authenticated associated data bound to workspace and connector identity.
- TOTP secrets are encrypted at rest and associated with the user identity.
- Session and one-time tokens are stored as hashes, not plaintext.
- Never return connector credentials or raw reset/verification tokens from public APIs.

## Input, request limits and CSRF

- JSON, form-data and raw webhook readers enforce streaming byte limits. Content-Length is not trusted as the only limit.
- Request data is validated with Zod before it reaches business logic.
- SQL queries are parameterized.
- CSV export neutralizes spreadsheet formula prefixes.
- CSV import checks connector/workspace ownership.
- Mutating browser requests use an Origin/Host guard. Missing Origin is allowed for server-to-server clients; webhook routes must apply their own authentication/signature controls.

## Rate limiting

- With `REDIS_URL`, an atomic Lua script increments counters and assigns TTL. If configured Redis is unavailable or returns invalid data, the limiter fails closed.
- Without Redis, a bounded/pruned in-process map is used. It is only suitable for a single replica, resets on restart and is not shared between replicas.
- Rate-limit IP selection uses Railway's overwritten `X-Real-IP` header; do not trust arbitrary `X-Forwarded-For` values.

## Browser security and outbound requests

- Security headers are configured in `next.config.mjs`; nonce-based CSP is generated per request in `middleware.ts`.
- `X-Powered-By` is disabled.
- Outbound webhook/mail relay requests use `lib/outbound.ts`: HTTPS on port 443, public DNS address validation and pinning, TLS verification, no redirects, and bounded payload/timeouts.
- Slack notifications are restricted to official Slack webhook hosts.

## Database and recovery

The database host is responsible for backups. The application repository contains backup tooling, but the presence of a script does not prove a backup is running or restorable. Operators must configure retention/alerts and perform a restore drill into a separate database.

## Verification status and limits

Automated CI currently covers dependency audit, TypeScript, production build, unit/security regression tests and a security smoke audit. Those checks do not replace:
- authenticated end-to-end tests against production,
- adversarial cross-workspace testing across every route,
- provider-side OAuth/webhook verification,
- backup restore and disaster-recovery drills,
- load/soak testing,
- independent penetration testing.

Report vulnerabilities with a reproducible route, role, request shape and impact. Never place live credentials or customer data in test fixtures or public issues.
