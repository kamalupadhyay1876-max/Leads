# LEads production audit — 14 December 2026

## Executive assessment

**Current live production-readiness estimate: 7.6/10.**  
**Code and engineering foundation estimate: 8.4/10.**

These are engineering assessments, not an independent certification. The live app is healthy, and several high-risk implementation defects have been corrected. It is still a controlled pilot, not a fully verified commercial SaaS.

- Production: https://leads-production-b3c80853.up.railway.app
- Live health: https://leads-production-b3c80853.up.railway.app/api/health
- Repository: https://github.com/kamalupadhyay1876-max/Leads
- Production checklist: [production-readiness.md](./production-readiness.md)

## Evidence and scope

Reviewed the GitHub source and PR diffs, CI results, Railway deployment state and sampled HTTP/deploy logs, Supabase role/table grants and advisors, and public production routes. The latest inspected live commit is `344f44baecfa9917034704c7d2ba7a79f7cc108e` (PR #46 merged and deployed).

Latest main CI passed:
- Full-history Gitleaks: 686 commits scanned, no unallowlisted leaks found.
- Dependency install/audit: 0 known vulnerabilities reported by `npm audit --audit-level=low`.
- Source-level security assertions: 104 passed, 0 failed.
- Additional suites: 35, 10 and 128 passed, 0 failed.
- OAuth exchange tests: 4 passed.
- TypeScript, production build and production-server smoke audit passed.

This review includes a full-history Gitleaks scan across 686 commits. It reported no unallowlisted findings after one exact fingerprint exception for the published RFC 6238 TOTP test vector in an old test commit. The current test source assembles that public vector from bytes. Pattern-based scanning is not a guarantee. This review is still not an independent penetration test, authenticated multi-workspace E2E, load test or restore drill. A green CI run does not prove the absence of vulnerabilities.

## Scorecard

| Area | Score | Reason |
|---|---:|---|
| Architecture and maintainability | 8.2/10 | Real PostgreSQL-backed app, workspace model and structured routes |
| CI and code quality | 8.6/10 | Multiple test layers, static security checks, dependency audit and production build |
| Authentication and application security | 8.0/10 | Scrypt passwords, hashed sessions, encrypted connector tokens, CSRF/CSP, bounded bodies and rate limits |
| Database security and tenant isolation | 6.8/10 | Restricted role provisioned but not active; tenant isolation remains application-enforced |
| Deployment reliability | 8.2/10 | Railway deployment succeeds; health and route smoke checks pass |
| Performance | 7.0/10 | Health probe had a cold sample around 2.4 seconds; warm-path profiling is still needed |
| Integrations | 6.0/10 | OAuth and Meta code hardened; real provider sandbox credentials and end-to-end flows remain unverified |
| Backup and recovery | 4.5/10 | R2 workflow exists but is disabled; no real backup or restore drill yet |
| Privacy and commercial readiness | 4.8/10 | Pilot notice is now truthful, but support contact, DPA, retention and deletion process are incomplete |

## Changes completed

### PR #35 — API and credential hardening
- Bounded request-body readers and safer route parsing.
- Atomic Redis rate limiting with fail-closed behavior when Redis is configured; bounded process-local fallback for one replica.
- TOTP secret encryption with user-bound AES-GCM.
- CSV formula-injection protection and workspace ownership validation on import.
- Safer email sender validation and timeout.
- Regression coverage added.

### PR #36 — production cleanup
- Removed the diagnostic route probe.
- Added a first-party SVG favicon and legacy ICO redirect.
- Updated stale production/security documentation.

### PR #37 — OAuth and provider hardening
- Google OAuth token exchange now sends a proper form-urlencoded POST.
- Meta app-secret probe no longer puts the app secret in a URL query string.
- Meta Graph API calls use v27.0.
- OAuth connector and encrypted token persistence is atomic.
- Sensitive API actions receive targeted rate limits.
- Invite tokens and API-key labels receive strict validation.

### PR #38 — backups and truthful legal notices
- Added a daily PostgreSQL 17 → private Cloudflare R2 backup workflow.
- The workflow requires verified TLS, downloads the uploaded object again and validates the remote archive.
- It is disabled until the owner configures secrets and `BACKUP_ENABLED=true`.
- Local backups now use private directory/file permissions and do not put the DB URL in the pg_dump command line.
- Privacy and Terms pages no longer claim the customer controls the database or can self-delete a whole workspace.

### PR #39 — CI cleanup
- Done — merged and deployed. Main CI passed on Node 24.
- Consolidated duplicate CI workflows, pinned current first-party actions to immutable SHAs and removed the old one-time cleanup workflow.
- The mobile ZIP upload helper is manual-only, rejects unsafe paths/symlinks/oversized archives and creates a review PR rather than pushing directly to main.

### PR #41 — truthful pilot signup UX
- Done — merged and deployed. The homepage hides the signup CTA when no email transport is configured; the signup page shows a pause notice instead of a form.
- The API already returned `503 email_unavailable` before creating an account; the UI now explains that state clearly.
- Removed the false homepage claim that the hosted deployment runs on the customer's own Postgres.

### PR #43 — email-dependent authentication UX
- Done — merged and deployed. The login page hides signup/password-reset links while email is unavailable, and the forgot-password page shows a clear pause notice instead of an unusable form.
- Existing login remains available; the reset API remains enumeration-safe and does not create reset tokens without a working mail transport.

### PR #46 — full-history secret scanning
- Done — merged and deployed. CI downloads the MIT-licensed Gitleaks CLI, verifies its SHA-256 digest and scans all refs/full Git history.
- Scan covered 686 commits and reported no leaks after one exact fingerprint allowlist for the public RFC 6238 TOTP test vector in an old test commit. The current test file no longer contains the encoded literal.
- The allowlist is one fingerprint only; no broad path/rule suppression.

## Live production checks

| Check | Observed result |
|---|---|
| Railway deployment | Success on commit `fca444d` |
| `GET /api/health` | HTTP 200; PostgreSQL connected; sampled latency about 2.18 seconds |
| `GET /api/leads` without a session | HTTP 401 |
| `GET /api/apikeys` without a session | HTTP 401 |
| `GET /route-probe.txt` | HTTP 404 |
| `GET /favicon.svg` | HTTP 200 in Railway HTTP logs |
| `GET /favicon.ico` | HTTP 308 redirect to the SVG in Railway HTTP logs |
| Privacy and Terms | Updated pilot notices served successfully |
| Homepage/signup gate | Homepage says signups paused; `/signup` shows the pause notice; no unusable form is shown |
| Login/reset gate | `/login` explains signup/reset pause; `/forgot` shows the pause notice; sign-in remains available |
| Homepage SEO | Crawler still reports `noindex,nofollow` on the Railway homepage despite source metadata declaring index/follow |
| Sampled server errors | No confirmed 5xx in the inspected sample; some 499 client-aborted requests |

The cold health probe took about 2.4 seconds in one sample. This is not proof of a slow SQL query; it needs connection-pool and cold-start profiling. The app should not scale replicas until Redis and database connection capacity are ready.

## Database security finding — important

The previous Railway database login was the Supabase `postgres` role. It was **not** a PostgreSQL superuser, but it had `BYPASSRLS`, `CREATEROLE` and `CREATEDB`. Rotating that password does not remove those privileges.

A restricted role pair has been provisioned and verified in Supabase:

- `leads_runtime`: NOLOGIN, BYPASSRLS, DML on public tables and sequences, no public-schema CREATE, no database CREATE and no TRUNCATE grant.
- `leads_runtime_login`: LOGIN, NOINHERIT, member of `leads_runtime`, default role set to `leads_runtime`, no role/database creation privileges.

**Not yet active:** `leads_runtime_login` has no password and Railway does not yet have `DATABASE_URL_LEAST_PRIVILEGE`. The live app still uses the old elevated `DATABASE_URL`.

The code now prefers `DATABASE_URL_LEAST_PRIVILEGE` and verifies that the session/active role cannot create roles/databases or truncate the leads table, while requiring BYPASSRLS for the current custom-auth model. Keep the old URL for rollback until the new role passes the health check.

### RLS and tenant isolation caveat

The 21 public application tables have RLS enabled. Supabase `anon` and `authenticated` have no application-table grants, so the Supabase Data API roles cannot directly read those tables. However, the LEads server uses a custom session system and a BYPASSRLS runtime role. **Tenant isolation is therefore enforced by server-side workspace scoping, not by database RLS policies.** The restricted role reduces database privilege but does not turn this into database-enforced tenant isolation. A future RLS-per-workspace design needs transaction-scoped workspace context and adversarial tests; do not add policies blindly.

## Remaining blockers — ordered

### P0 — before real customer data
1. **Activate the restricted database login.** In Supabase SQL Editor, set a unique password using a password manager:
   ```sql
   ALTER ROLE leads_runtime_login WITH PASSWORD '<unique password>';
   ```
   Then add Railway `DATABASE_URL_LEAST_PRIVILEGE`:
   ```text
   postgresql://leads_runtime_login.qczicmuuwctjslhukrbi:<PASSWORD>@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require
   ```
   Never send the password in chat. Keep old `DATABASE_URL` until the new health check passes; then remove/rotate the elevated credential.
2. **Configure real email delivery.** Resend Free currently advertises 3,000 emails/month, 100/day and 3 sender domains. A domain you control still needs DNS verification. Add `RESEND_API_KEY` and verified `MAIL_FROM` in Railway. Until a verified sender works, public signup verification and password reset are not ready.
3. **Keep public customer onboarding paused** until the restricted DB role and email delivery are verified.

### P1 — reliability and privacy
4. Create a private Cloudflare R2 bucket, add the GitHub Actions secrets listed in [production.md](./production.md), configure a 14-day `leads/` lifecycle rule, set repository variable `BACKUP_ENABLED=true`, run one backup and verify the remote object.
5. Restore a real backup into a separate Supabase database. The current workflow validates archive readability and byte equality; it does not prove a full restore.
6. Publish a monitored support/privacy contact, finalize a DPA/subprocessor list and retention schedule, and implement a full workspace deletion process. The current Terms/Privacy pages disclose these gaps.
7. Make the GitHub repository private if source confidentiality is intended. It was still public at the time of this audit. Enable main-branch protection with required CI checks; the GitHub admin endpoint was not readable through the current integration, so protection status is unverified.
8. Complete authenticated two-workspace E2E tests for reads, writes, import/export, webhooks, invites, MFA and platform-admin actions.

### P2 — scale and polish
9. Configure Upstash Redis before adding replicas. Free currently advertises one database, 250 MB, 500,000 commands/month and 10 GB monthly bandwidth; suitable for a small pilot, not an SLA-backed deployment.
10. Add error/uptime monitoring, run load/soak tests, profile cold database connections, and complete an independent penetration test.
11. Confirm public homepage indexing on a custom domain before SEO launch. The crawler reports `noindex,nofollow` on the homepage, while the app layout declares index/follow. This mismatch needs response-header verification; do not assume the source metadata is winning.

## Free-first infrastructure

- **Email:** [Resend pricing](https://resend.com/pricing). Free allowance is limited; a domain you own is still required for a verified sender.
- **Shared rate limiting:** [Upstash Redis pricing](https://upstash.com/pricing/redis). Free tier is useful for a small single-service pilot; monitor its command and bandwidth limits.
- **Off-site backup:** [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) and [R2 data security](https://developers.cloudflare.com/r2/reference/data-security/). Free allowance currently includes 10 GB-month storage, 1 million Class A operations and 10 million Class B operations/month, with no egress charge. The workflow uses a private bucket and R2-managed at-rest encryption; it is not active until configured.

## Safety and honesty

- No production secret values were read or included in this report.
- No production customer records were modified by the audit.
- The restricted role pair was provisioned without setting a password or switching Railway.
- The R2 workflow is not claimed as active backup until a real remote upload succeeds.
- A passing CI build is not a penetration test, a full-history secret scan or a disaster-recovery restore test.
