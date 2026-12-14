# LEads production-readiness execution plan

Last reviewed: 2026-12-14. Status is based on the repository, GitHub Actions and Railway evidence available at this review. Do not mark a provider integration complete until it has been exercised end-to-end.

## Release ledger

| Priority | Work | Status | Acceptance evidence |
| --- | --- | --- | --- |
| P0 | Bounded request-body parsing across API routes | Done — PR #35 merged and deployed | CI tests/build/smoke audit passed on merge commit |
| P0 | Replace EOL Node 20 production image | Done — PR #48 merged/deployed | All Docker stages use Node 24 Alpine; CI and package engine floor are also Node 24 |
| P0 | Redis atomic limiter and fail-closed behavior when configured | Done in code — PR #35 deployed | Unit/security tests pass; Redis provider still not configured |
| P0 | Encrypt TOTP secrets and harden CSV import/export | Done in code — PR #35 deployed | Regression tests pass; authenticated MFA/import flows still require live test |
| P0 | Correct OAuth exchange transport, atomic persistence and rate limits on sensitive actions | Done — PR #37 merged and deployed | OAuth mock tests pass; live Google/Meta sandbox callback still needs owner credentials |
| P1 | Move Meta app-secret probe out of query strings and upgrade Graph API to v27.0 | Done — PR #37 merged and deployed | Static regression checks pass; real Meta sandbox verification still required |
| P1 | Correct production/security documentation | Done — PR #36 merged and deployed | Live documentation and deployment verified |
| P1 | Remove public route-probe artifact | Done — PR #36 merged and deployed | Live `GET /route-probe.txt` returns 404 |
| P1 | Add first-party favicon | Done — PR #36 merged and deployed | Live `/favicon.svg` returns 200; `/favicon.ico` redirects with 308 |
| P1 | Configure transactional email | Blocked on owner credentials/domain verification | Real signup verification and password reset email received and consumed |
| P1 | Automated private R2 backup | Done — PR #38 merged and deployed; owner setup pending | Daily workflow is registered but stays disabled until secrets and `BACKUP_ENABLED=true` are configured |
| P1 | Database isolated restore drill | Not yet complete | Restore a real backup into a separate database; record recovery time and steps |
| P1 | Make source repository private | Owner action required | GitHub repository visibility shows Private |
| P1 | Gate public signup until email transport is verified | Done — PR #41 merged/deployed | Homepage CTA and signup form remain paused until `canSend()` is true |
| P1 | Gate password-reset form and email-dependent login links | Done — PR #43 merged/deployed | Login remains available; signup/reset links and forgot-password form are hidden until email is configured |
| P1 | Add full-history secret scanning | Done — PR #46 merged/deployed | MIT Gitleaks CLI scans all refs/history; 740 commits scanned with one exact public RFC test-vector fingerprint exception |
| P1 | Harden scheduled workflow sweep endpoint | Done — PR #51 merged/deployed | 256-bit minimum secret, constant-time comparison, trusted-IP rate limit and no caller-IP echo; CI and production deployment passed |
| P1 | Scope generic WhatsApp verification to connector workspace | Done — PR #53 merged/deployed | Workspace credential lookup, constant-time comparison, 10/min handshake limit and bounded challenge; live invalid-key probe returns 404 |
| P1 | Expand tenant-isolation source audit | Done — PR #54 merged/deployed | 14 tenant-owned tables and 74 SQL statements scanned; 0 unscoped findings; webhook, invite, bot-webhook and OAuth routes included |
| P1 | Scope key-based webhook and invite updates | Done — PR #54 merged/deployed | Connector activity, inbound WhatsApp lead notes and invite acceptance updates all include workspace_id predicates |
| P1 | Make public homepage indexable and auth routes private | Done — PRs #55 and #56 merged/deployed | Live browser confirms homepage index/follow + canonical; login/signup/app noindex; sitemap only contains public root/help |
| P1 | Keep one PostgreSQL connection warm | Done — PR #57 merged/deployed | Railway HTTP logs: first cold health probe 1,123 ms; subsequent warm probes 111–131 ms; DB SELECT 1 mean 0.01 ms, max 0.06 ms |
| P1 | Configure workflow sweep secret and schedule | Owner configuration required | Set a random 32-byte-or-longer `SWEEP_SECRET` in Railway and configure a scheduled caller; test one workspace safely |
| P1 | Protect main branch | Not verified — GitHub admin endpoint unavailable to this integration | Require passing CI checks, block force pushes and branch deletion |
| P1 | Replace elevated postgres runtime login with restricted runtime role | Role pair provisioned; password hash now exists; Railway variable still missing | Add `DATABASE_URL_LEAST_PRIVILEGE` in Railway using the password already stored by the owner; confirm app role self-check and health; keep old URL for rollback |
| P1 | Adversarial tenant-isolation pass | Not yet complete | Two disposable workspaces; cross-tenant read/write/import/export/webhook attempts all denied |
| P1 | Move tenant isolation to database-enforced RLS | Not yet complete | Add transaction-scoped workspace context and per-table policies; remove `BYPASSRLS` only after negative cross-tenant tests pass |
| P2 | Shared Redis provider | Owner account/config required before scaling | Redis Lua limiter verified; outage test returns fail-closed; no memory downgrade |
| P2 | Authenticated browser E2E | Not yet complete | Signup, verify, login, MFA, reset, CRUD, CSV, team, connectors and logout tested with disposable accounts |
| P2 | Observability and alerting | Not yet complete | Error alerts, uptime alerts, DB saturation signals and rate-limit metrics tested |
| P2 | Performance/load test | Not yet complete | p50/p95/p99 captured under representative load; no unbounded pool/queue growth |
| P2 | Resolve homepage crawler metadata discrepancy | Done — PRs #55 and #56 merged/deployed | Live homepage renders `index, follow` and canonical root; `/help` index/follow; `/login`, `/signup` and `/app` noindex/nofollow |
| P1 | Publish monitored support/privacy contact and complete DPA/subprocessor/retention review | Owner action required | Public users have a real contact channel and reviewed data-processing terms |
| P1 | Implement full workspace deletion and backup-retention deletion process | Not yet complete | Owner can delete a workspace and confirm backup copies expire under documented retention |
| P3 | Billing/entitlement and legal review | Not yet complete | Provider sandbox tests, entitlement tests, terms/privacy review and data deletion/export checks |

## Latest infrastructure audit

- Supabase project: `ACTIVE_HEALTHY`, PostgreSQL 17.12, Sydney (`ap-southeast-2`).
- Supabase security/performance/health advisor checks: no warning/critical findings. Informational lint still reports 21 RLS-enabled tables with no policies; `anon` and `authenticated` have no application-table grants. Runtime role still uses `BYPASSRLS`, so app-layer tenant scoping remains the isolation boundary.
- Informational performance lint reports 38 unused-index candidates; do not drop these without query-plan evidence.
- Railway has no `DATABASE_URL_LEAST_PRIVILEGE`, `RESEND_API_KEY`, `MAIL_FROM`, `REDIS_URL` or `SWEEP_SECRET` variable names at last inspection. Secret values were not read.
- All 21 public application tables currently report zero rows in the latest inspected database snapshot; no production records were changed during the audit. The Singapore app and Sydney Supabase pooler resolved successfully in the latest DNS sample; one earlier transient `EAI_AGAIN` resolved and did not recur. The warm-pool release reduced Railway HTTP health duration from a 1,123 ms cold connection to 111–131 ms warm probes.

## Free-first provider research

These are published free tiers checked on 2026-12-14. Free tiers can change and are not uptime guarantees.

- **Email — Resend Free:** currently advertises 3,000 transactional emails/month, capped at 100/day, with up to 3 domains. A sending domain must be verified. LEads needs `RESEND_API_KEY` and a verified `MAIL_FROM` address. See [Resend pricing](https://resend.com/pricing).
- **Shared rate-limit store — Upstash Redis Free:** currently advertises one free database, 250 MB, 500,000 commands/month and 10 GB monthly bandwidth. LEads uses the Redis REST endpoint with `REDIS_URL` and optional `REDIS_TOKEN`; the endpoint must support `EVAL`. See [Upstash Redis pricing](https://upstash.com/pricing/redis).
- **Off-site backup target — Cloudflare R2 Standard:** currently includes 10 GB-month storage, 1 million Class A operations and 10 million Class B operations per month, with no egress charge. PR #38 adds the backup workflow; credentials, retention and a full restore drill remain owner tasks. R2 encrypts stored objects at rest with AES-256 and protects transfer with TLS. See [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and [R2 data security](https://developers.cloudflare.com/r2/reference/data-security/).
- **Database backup constraint — Supabase Free:** automatic backups and PITR are not included. Manual exports through Supabase CLI are available; do not claim automated recovery until an independent scheduled backup and restore are proven. See [Supabase Free backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups) and [backup docs](https://supabase.com/docs/guides/platform/backups).

## Safe execution order

1. PRs #35, #36, #37, #38, #41, #43, #46, #48, #51, #53, #54, #55, #56 and #57 are merged and deployed. Latest code commit `d2c70f9` is live in Railway Singapore; health is HTTP 200 and PostgreSQL is connected. App runs one replica in Railway Singapore; database remains in Supabase Sydney. Live health is HTTP 200; favicon SVG is HTTP 200, legacy ICO redirects with 308, and the diagnostic probe returns 404. Anonymous access checks returned HTTP 401 on 20 sensitive GET API routes, including leads, API keys, audit, auth/MFA/sessions, blueprints, bots, calls, connectors, notifications, overview, payments, platform overview/payments, reports, settings, team, workflows, workspace and workspaces. Tenant-isolation CI now checks 74 SQL statements across 14 tenant-owned tables with zero source-level findings.
2. PR #39, #41, #43, #46 and #48 are merged/deployed: CI and all production Docker stages run Node 24, full-history Gitleaks scanning passes (740 commits in the latest run), obsolete workflows are removed, mobile ZIP uploads go through a reviewed PR, and all email-dependent signup/reset UI is gated until email is ready. Old overlapping PRs #11, #31 and #32 are closed as superseded.
3. The `leads_runtime_login` password hash is now present in Supabase; do not rotate it again casually. Add the restricted session-pooler URL as Railway `DATABASE_URL_LEAST_PRIVILEGE` using the password in the owner's password manager, then verify the app's database-role self-check and health endpoint. Keep the old URL for rollback until verified.
4. Keep public signup gated until the owner configures and verifies a sending domain and tests real email delivery.
5. Make the GitHub repository private and enable main-branch protection with required CI checks.
6. Create a private R2 bucket, add the required GitHub Actions secrets, set `BACKUP_ENABLED=true`, run one backup and verify the remote object.
7. Restore a real backup into a separate Supabase database; record recovery time and re-run tenant-isolation checks.
8. Configure Upstash Redis before enabling multiple app replicas. Test Redis outage and ensure protected requests fail closed.
9. Run authenticated two-workspace E2E and adversarial authorization tests with disposable accounts. Clean all test records afterward.
10. Add monitoring and run representative load/soak tests before opening wider customer access.

## Hard safety rules

- Never paste production secrets into chat, issues, PR descriptions or logs.
- Never upload production database dumps to a public repository or public Actions artefact.
- Never test destructive workflows against real customer workspaces.
- Do not rotate `ENCRYPTION_KEY` casually: existing encrypted connector/TOTP values may become unreadable. Use a planned migration/re-encryption procedure.
- Do not increase replicas until shared Redis rate limiting and database pool capacity are reviewed.
- A green CI build is not a penetration test, backup restore drill, or proof of zero vulnerabilities.


## Prebuilt automation expansion (PR #61)

- 57 workflow blueprints are included in the current candidate catalogue: 36 existing recipes plus 21 additional sales/AI-assisted recipes.
- The additional AI-assisted recipes write reviewable notes/drafts; they are not autonomous tool-using agents and do not send AI-generated text to customers.
- New blueprints with missing credentials or required configuration are installed disabled. Owners must configure the provider and explicitly enable them.
- Messaging recipes require the workspace's own provider credentials and valid customer consent. Do not enable outbound contact without checking applicable channel rules.
