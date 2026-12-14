# LEads production audit — 14 December 2026

## Executive assessment

**Current live production-readiness estimate: 7.8/10.**  
**Code and engineering foundation estimate: 8.7/10.**

These are engineering assessments, not an independent certification. The live app is healthy, and several high-risk implementation defects have been corrected. It is still a controlled pilot, not a fully verified commercial SaaS.

- Production: https://leads-production-b3c80853.up.railway.app
- Live health: https://leads-production-b3c80853.up.railway.app/api/health
- Repository: https://github.com/kamalupadhyay1876-max/Leads
- Production checklist: [production-readiness.md](./production-readiness.md)

## Evidence and scope

Reviewed the GitHub source and PR diffs, CI results, Railway deployment state and sampled HTTP/deploy logs, Supabase role/table grants and advisors, and public production routes. The latest inspected live deployment is `5f14d5a5139b5755342ce0d94f3d5c00c6500eae` (PR #51). Railway is configured for one replica in Singapore; Supabase remains in Sydney. Railway is configured for one replica in Singapore; Supabase remains in Sydney.

Latest main CI passed:
- Full-history Gitleaks: 686 commits scanned, no unallowlisted leaks found.
- Dependency install/audit: 0 known vulnerabilities reported by `npm audit --audit-level=low`.
- Source-level security assertions: 107 passed, 0 failed.
- Additional suites: 35, 10 and 128 passed, 0 failed.
- OAuth exchange tests: 4 passed.
- TypeScript, production build and production-server smoke audit passed.

This review includes a full-history Gitleaks scan across 686 commits. It reported no unallowlisted findings after one exact fingerprint exception for the published RFC 6238 TOTP test vector in an old test commit. The current test source assembles that public vector from bytes. Pattern-based scanning is not a guarantee. This review is still not an independent penetration test, authenticated multi-workspace E2E, load test or restore drill. A green CI run does not prove the absence of vulnerabilities.

## Scorecard

| Area | Score | Reason |
|---|---:|---|
| Architecture and maintainability | 8.2/10 | Real PostgreSQL-backed app, workspace model and structured routes |
| CI and code quality | 8.9/10 | Multiple test layers, static security checks, dependency audit and production build; Node 24 in CI and all production Docker stages |
| Authentication and application security | 8.1/10 | Scrypt passwords, hashed sessions, encrypted connector tokens, CSRF/CSP, bounded bodies and rate limits |
| Database security and tenant isolation | 6.8/10 | Restricted role provisioned but not active; tenant isolation remains application-enforced |
| Deployment reliability | 8.5/10 | Railway deploy succeeds in Singapore; health and route smoke checks pass |
| Performance | 7.5/10 | Moved the app closer to Indian users and the Sydney database; post-move HTTP logs show fast warm responses but the sample is too small for a load claim |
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


### PR #48 — supported production runtime
- Done — merged and deployed. All three Docker stages now use Node 24 Alpine, matching CI; package engines and lockfile require Node 24.
- Root cause: production images still used Node 20 after its 2026-04-30 end-of-life date. Node 24 remains a supported LTS line.
- A regression assertion now fails if the Docker stages drift back to Node 20.

### PR #51 — scheduled workflow sweep hardening
- Done — merged and deployed as commit `5f14d5a`.
- The sweep endpoint now enforces a 32-byte minimum secret and constant-time comparison, rate-limits requests by trusted edge IP, and no longer echoes the caller IP.
- Added two regression assertions; CI, TypeScript, production build and smoke audit passed.
- Owner configuration remains: set `SWEEP_SECRET` (at least 32 random bytes) and configure a scheduler if idle-lead automations should run without a signed-in user.

## Live production checks

| Check | Observed result |
|---|---|
| Railway deployment | Success on commit `5f14d5a`; Node 24 Docker image; Singapore region; one replica; no attached volume |
| `GET /api/health` | HTTP 200; PostgreSQL connected; after region move, Railway HTTP log sample includes 107–144 ms warm health requests and one 1.23 s cold request |
| `GET /api/leads` without a session | HTTP 401 |
| `GET /api/apikeys` without a session | HTTP 401 |
| 20 sensitive GET API routes without a session | All returned HTTP 401, including platform admin routes, workspace routes, CRM routes, integrations and account routes |
| `GET /route-probe.txt` | HTTP 404 |
| `GET /favicon.svg` | HTTP 200 in Railway HTTP logs |
| `GET /favicon.ico` | HTTP 308 redirect to the SVG in Railway HTTP logs |
| Privacy and Terms | Updated pilot notices served successfully |
| Homepage/signup gate | Homepage says signups paused; `/signup` shows the pause notice; no unusable form is shown |
| Login/reset gate | `/login` explains signup/reset pause; `/forgot` shows the pause notice; sign-in remains available |
| Homepage SEO | Browser inspection confirms an actual rendered `<meta name="robots" content="noindex, nofollow">` on `/`, `/login` and `/signup`; no `X-Robots-Tag` header. Source root metadata declares index/follow. Root cause of this source/runtime mismatch is unresolved; do not launch SEO until fixed |
| Sampled server errors | No confirmed 5xx in the inspected sample; some 499 client-aborted requests |

The app was previously in Railway US East while Supabase was in Sydney. It has now moved to Railway Singapore (the nearest Asia-Pacific region Railway currently offers), reducing geographic distance to India and the database. The new deploy had one transient DNS `EAI_AGAIN` failure resolving the Supabase pooler; the next probes recovered and the latest health is HTTP 200. Do not scale replicas until shared Redis and database connection capacity are ready.

## Database security finding — important

The previous Railway database login was the Supabase `postgres` role. It was **not** a PostgreSQL superuser, but it had `BYPASSRLS`, `CREATEROLE` and `CREATEDB`. Rotating that password does not remove those privileges. The current Railway variable-name check confirms `DATABASE_URL_LEAST_PRIVILEGE`, `RESEND_API_KEY`, `MAIL_FROM`, `REDIS_URL` and `SWEEP_SECRET` are still absent.

A restricted role pair has been provisioned and verified in Supabase:

- `leads_runtime`: NOLOGIN, BYPASSRLS, DML on public tables and sequences, no public-schema CREATE, no database CREATE and no TRUNCATE grant.
- `leads_runtime_login`: LOGIN, NOINHERIT, member of `leads_runtime`, default role set to `leads_runtime`, no role/database creation privileges.

**Not yet active:** the `leads_runtime_login` role now has a password hash in Postgres, but Railway still does not have `DATABASE_URL_LEAST_PRIVILEGE`. The app therefore still falls back to `DATABASE_URL`; the new credential has not been tested from Railway. Do not paste or reveal it in chat.

The code now prefers `DATABASE_URL_LEAST_PRIVILEGE` and verifies that the session/active role cannot create roles/databases or truncate the leads table, while requiring BYPASSRLS for the current custom-auth model. The active role still bypasses RLS; this is a reduction from the old `postgres` login's role-management privileges, not database-enforced tenant isolation. Keep the old URL for rollback until the new role passes the health check.

### RLS and tenant isolation caveat

The 21 public application tables have RLS enabled but no policies (Supabase reports this as an informational lint finding). Supabase `anon` and `authenticated` have no application-table grants, so the Supabase Data API roles cannot directly read those tables. The current Supabase advisor run reports no warning/critical security, performance or health issues; it reports 38 informational unused-index candidates, which were not blindly dropped. However, the LEads server uses a custom session system and a BYPASSRLS runtime role. **Tenant isolation is therefore enforced by server-side workspace scoping, not by database RLS policies.** The restricted role reduces database privilege but does not turn this into database-enforced tenant isolation. A future RLS-per-workspace design needs transaction-scoped workspace context and adversarial tests; do not add policies blindly.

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

## Current infrastructure findings

- Railway variables still do not include `RESEND_API_KEY`, `MAIL_FROM`, `REDIS_URL` or `DATABASE_URL_LEAST_PRIVILEGE`; values were not read.
- Supabase metadata shows the project is `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `ap-southeast-2` (Sydney).
- The 21 public application tables currently report zero rows. No production records were changed during this audit.
- Old overlapping PRs #11, #31 and #32 were closed as superseded by the rebased and merged PR #35; no unreviewed duplicate security branch remains open.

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
