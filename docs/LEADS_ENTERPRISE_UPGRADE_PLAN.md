# Leads — Enterprise SaaS Upgrade Plan

**Status:** Working product strategy and engineering execution plan  
**Baseline:** Repository `main` at `201f9a877b7ed731855e8a1c604ddd42325828a5`  
**Hosting:** Railway application + Supabase PostgreSQL  
**Current stack:** Next.js 15 / React 19 / TypeScript / PostgreSQL (`pg`)  
**Principle:** Improve the existing product in verified, reversible increments. Do not replace a working subsystem merely to adopt a fashionable stack.

---

## 1. Product direction

Leads should become a **clear, fast revenue-workspace for small and growing sales teams**: every enquiry enters one inbox, gets an owner and next step, moves through a visible pipeline, and produces a reliable customer history and revenue report.

It should not become a cluttered "everything app". Every module must support one of four jobs:

1. Capture demand.
2. Convert demand into revenue.
3. Keep customers and teams moving.
4. Show what is working and what needs attention.

### Product promise

**No lead gets lost. Every next action is obvious. Every automation is explainable. Every number is traceable to real data.**

### Product principles

- **One clear next action:** The home screen should answer "What needs my attention today?"
- **Fast capture:** Manual entry, CSV and connected sources must not require a long setup.
- **Progressive complexity:** Basic CRM is simple by default; advanced controls appear when needed.
- **Trust over theatrics:** Never show fake AI activity, fabricated analytics, simulated integration status or fake customer data.
- **Human control:** AI may draft and recommend; sending messages, placing calls, changing money or deleting data needs explicit policy and/or approval.
- **Tenant safety:** A workspace must never see another workspace's records.
- **Reversible changes:** Migrations, bulk edits, imports, automation changes and releases need a rollback or recovery path.
- **Open standards first:** Prefer documented APIs, PostgreSQL, webhooks, CSV and portable exports. Avoid paid-only dependencies unless they clearly justify their cost.

## 2. Target users and core jobs

| User | Main job | Product outcome |
|---|---|---|
| Owner / founder | See leads, revenue and team follow-ups | A reliable daily command centre |
| Sales manager | Assign, prioritize and inspect pipeline | Clear ownership and predictable execution |
| Sales representative | Contact leads and record next steps quickly | Less admin, fewer missed follow-ups |
| Operations / admin | Connect lead sources and configure rules | Reliable integrations and auditability |
| Platform operator | Manage plans, workspaces and incidents | Safe, observable SaaS operations |

**Initial market assumption:** India-friendly SMB and service-business workflows, with configurable currency, timezone, phone format and locale. This is an assumption to validate, not a hard-coded market restriction.

## 3. Current repository baseline

The repository already contains meaningful foundations:

- Workspace-based data model and server-side session authentication.
- Lead inbox, lead detail, pipeline, reports, team, connectors and settings.
- Manual entry, CSV import/export, generic webhooks, Google Sheets, Meta Lead Ads and WhatsApp connector paths.
- API keys, audit log, notifications, invites, plan entitlements and platform administration.
- Workflow builder, workflow templates, starter packs, bot templates and a workflow runner.
- Password hashing with scrypt, opaque session tokens, AES-256-GCM credential sealing, request validation, CSRF origin checks, CSP nonce and security headers.
- Automated source-level tenant isolation and security tests.

### Known release blockers / gaps from the current audit

| Priority | Finding | Required action |
|---|---|---|
| P0 | Public `/` and `/login` return repeated HTTP 307 responses; browser reports `ERR_TOO_MANY_REDIRECTS` | Trace the redirect `Location` chain at the Railway edge/runtime; current checked-in `app/page.tsx`, `app/login/page.tsx` and `middleware.ts` contain no redirect for these public routes, so do not guess at a code change |
| P0 | Live Railway health reports PostgreSQL unreachable | Rotate the exposed DB credential, set a fresh secret, verify host/user/port/SSL and prove a real query from the deployed process |
| P0 | App connection uses the default `postgres` identity in the supplied connection format | Review least-privilege runtime role; do not blindly change roles before grants and tenant policies are designed |
| P0 | RLS is enabled on public tables but no policies were found in the prior audit | Review exposed-schema grants and choose a tested RLS strategy compatible with the app's custom session auth |
| P0 | Workflow UI's old "Test" action called the real event runner | Replace with a read-only preview; retain real execution only for event-driven or explicitly confirmed runs |
| P1 | Arbitrary user-configured HTTPS webhook destinations need SSRF controls | Block loopback, private, link-local and reserved IPs; validate DNS and redirects; pin/validate outbound destinations |
| P1 | Runtime rate limiting can fall back to per-process memory when Redis fails | Make production behavior explicit; alert and fail closed for sensitive endpoints when shared limiting is required |
| P1 | Health endpoint exposes detailed infrastructure/configuration metadata publicly | Split minimal liveness from authenticated operator diagnostics |
| P1 | 13 foreign-key indexes were flagged by Supabase performance checks | Review each query and add only indexes justified by workload and query plans |
| P1 | Email, Meta, Google and WhatsApp credentials are not fully configured | Complete provider setup and verify each connector end-to-end |
| P1 | Backup/restore and operational recovery are not proven by a restore drill | Schedule backups, restore to an isolated target and document RPO/RTO |
| P2 | Some documentation is stale and contradicts the current code (MFA, password reset, CSP, audit counts) | Reconcile docs with actual implementation and CI evidence |
| P2 | UI is functional but visually plain and inconsistent across modules | Establish one premium design system and refactor module-by-module |
| P2 | CRM entities are still lead-centric | Add first-class contacts, companies/accounts, deals, tasks and activity timeline incrementally |

Do not delete the 25 indexes reported as unused until production query statistics exist. A new or lightly used database can make valid indexes look unused.

## 4. Information architecture

Keep the primary navigation short and task-oriented:

1. **Today** — tasks due, new leads, overdue follow-ups, high-value opportunities and team alerts.
2. **Inbox** — every lead, source, owner, status, priority and next action.
3. **Pipeline** — deals grouped by stage with value, close date and forecast.
4. **Contacts** — people and communication history.
5. **Companies** — organizations, linked contacts and opportunities.
6. **Activities** — calls, meetings, emails, notes and tasks in one timeline.
7. **Automations** — triggers, conditions, actions, run history and failures.
8. **Channels** — email, WhatsApp and connected lead sources with real connection state.
9. **Reports** — conversion, response speed, source quality, revenue and team performance.
10. **Team & Settings** — roles, permissions, workspace, integrations, security and billing.

Use role-aware navigation and contextual actions. Do not expose platform administration to ordinary workspace members.

## 5. Feature specification

### 5.1 Lead and contact management

- Fast create, edit, assign, merge, archive and restore.
- Duplicate detection using normalized email, phone and external IDs; show a merge preview before merging.
- Custom fields with type, validation, visibility and workspace-level configuration.
- Lead source attribution, campaign/source metadata and original raw payload.
- Priority, tags, owner, next activity, last contacted time and lead score with an explanation.
- Saved views and filters; cursor pagination for large datasets.
- Bulk actions with a preview, permission check and audit entry.
- Import mapping, validation preview, duplicate policy, row-level error export and resumable large imports.
- Export only fields the actor is authorized to view.

### 5.2 Companies, deals and revenue

- Companies/accounts with domains, industry, owner and linked contacts.
- Multiple pipelines and configurable stages.
- Deals/opportunities with amount, currency, probability, expected close date, products and contacts.
- Stage transition rules, loss reasons and change history.
- Forecast by weighted pipeline, committed deals and period.
- Quotes/proposals as a later module; never imply e-signature or payment processing until integrated and verified.

### 5.3 Activities and customer timeline

- Tasks, reminders, calls, meetings, emails, notes and status changes.
- One chronological timeline on each lead/contact/company/deal.
- Due date, owner, priority, outcome, duration and related record.
- Follow-up creation from every customer interaction.
- Calendar integration only after OAuth, token refresh, permissions and event-sync tests pass.

### 5.4 Communication workspace

- Shared customer conversation history across connected channels.
- Email templates, scheduled sends, delivery status and bounce/error handling.
- Official WhatsApp Business Cloud API only; templates, consent, opt-out, delivery callbacks and policy limits must be respected.
- Click-to-call first; telephony provider integration later, with call status and recordings only where lawful and consented.
- All outbound communication must be idempotent and logged. Retries must not send duplicates.

### 5.5 Automations

- Trigger → conditions → actions, with clear labels and a readable execution summary.
- Trigger examples: lead created, stage changed, form submitted, task overdue, inbound message received.
- Actions: assign, update stage, create task, notify, send email/WhatsApp, call approved webhook.
- Read-only preview that never sends messages or changes records.
- Explicit manual run with a confirmation screen showing the exact lead, recipients and external side effects.
- Event-driven runs need idempotency keys, bounded retries, backoff, timeout, run state, error details and dead-letter handling.
- Pause, resume, replay and audit controls.
- Workflow edits must be versioned so an in-flight run uses the graph version it started with.

### 5.6 Reporting and intelligence

- Lead volume and conversion by source, campaign, owner and period.
- Speed-to-first-response and overdue follow-up rate.
- Pipeline value, weighted forecast, win/loss reasons and average sales cycle.
- Activity and workload by team member.
- Drill-down from every metric to the underlying authorized records.
- Define metric formulas centrally; dashboard cards and exports must use the same query logic.
- No hard-coded/demo metrics in production.

### 5.7 AI assistance — staged, not a gimmick

- Summarize a lead's history and latest conversation.
- Draft an email or WhatsApp response using approved customer context.
- Suggest the next action with a short explanation and supporting records.
- Detect likely duplicates and missing fields.
- Lead scoring with visible factors and a way to correct the score.
- Natural-language search over the current user's authorized workspace.
- Automation draft generation from plain language, followed by a human review.
- AI must not autonomously send external messages, change payment data, delete records or alter permissions without explicit authorization.
- Provider routing, usage budgets, redaction, retention and failure fallback must be explicit. Keep AI optional and BYOK-friendly where practical.

### 5.8 Integrations and services

| Integration | Purpose | Release gate |
|---|---|---|
| Generic webhooks | Receive leads from any form or service | Signature verification, replay protection, idempotency |
| CSV | Import/export | Preview, mapping, duplicate policy, errors |
| Google Sheets | Lead sync | OAuth, scopes, refresh and conflict handling |
| Meta Lead Ads | Lead capture | App review, webhook verification, token refresh |
| WhatsApp Cloud API | Inbound/outbound conversation | Official API, template/consent rules, status callbacks |
| Transactional email | Verification, invites, resets and CRM mail | Verified sender domain, bounce handling |
| Slack / Telegram | Internal alerts | Workspace-owned credentials and delivery logs |
| Calendar | Meetings and reminders | OAuth scopes, event idempotency and sync recovery |
| Payment provider | Subscription billing or customer payment links | Separate provider integration, signed webhooks, reconciliation and refunds |

Integrations must show one of: **Connected**, **Needs attention**, **Paused**, **Not configured**. Never show "Connected" merely because a secret exists.

## 6. Premium UI/UX direction

### Visual identity

- Quiet luxury, editorial clarity and a serious business-tool feel.
- Warm porcelain / ivory surfaces, deep ink typography, restrained forest or bronze accent.
- One consistent type system with a distinctive display face and highly readable interface face.
- Strong spacing rhythm, precise alignment, subtle borders and carefully used depth.
- No purple-neon gradients, excessive glassmorphism, fake AI glow, decorative dashboards or oversized empty cards.
- Use real customer data and meaningful empty states, not decorative charts.

### Interaction rules

- Every page has one obvious primary action.
- Search and global create actions are always easy to reach.
- Lead details open as a focused workspace with summary, timeline and next action.
- Tables support keyboard navigation, sorting, filters, saved views and bulk actions.
- Mobile layouts prioritize capture, calling, messaging and follow-up; no horizontal table scrolling.
- Every form has visible labels, inline validation, disabled/loading states and a clear success/error result.
- Destructive actions require a summary and confirmation; undo where feasible.
- Respect reduced-motion, visible focus, contrast and 44px+ touch targets.
- Target WCAG 2.2 AA; test with keyboard and screen readers, not only automated scans.

### Screen acceptance criteria

- **Today:** meaningful actions load from live data; no empty decorative chart.
- **Inbox:** search/filter/pagination are stable; opening a record never loses current filters.
- **Lead detail:** all changes persist and appear in the timeline; activity and next task are visible.
- **Pipeline:** drag/drop or stage change has optimistic feedback and rollback on failure.
- **Reports:** every metric can be traced to the exact filtered records.
- **Automation:** preview is side-effect free; real run has explicit confirmation and a complete log.
- **Settings:** credentials are masked, tested, scoped and revocable.

## 7. Technical architecture

### Keep the existing stack initially

- **Web:** Next.js App Router 15, React 19, TypeScript.
- **API:** Next.js Route Handlers with shared Zod validation, auth, error and audit helpers.
- **Database:** Supabase-managed PostgreSQL, accessed from the Railway server through the correct pooler mode.
- **DB client:** `pg`, parameterized SQL and explicit transactions for multi-step writes.
- **Hosting:** Railway for the current persistent Node service.
- **Rate limiting:** Redis/Upstash when multiple replicas are introduced; production must not silently downgrade to per-process limits.
- **Email:** Resend or a verified SMTP/webhook provider.
- **Files:** Supabase Storage or S3-compatible object storage after access policies and lifecycle rules are verified.
- **Monitoring:** structured logs, request IDs, error tracking and database/query metrics.

Do not migrate to a new ORM, auth provider or hosting platform merely for fashion. A migration is justified only if a measured reliability, security or maintainability problem is solved.

### Backend boundaries

- Route handlers: HTTP parsing, auth, validation and response mapping only.
- Services: lead/deal/activity/workflow business rules.
- Repositories: parameterized SQL and transaction boundaries.
- Integrations: provider-specific adapters, normalized errors and webhook verification.
- Jobs: durable outbox/worker for retries and long-running operations.
- Audit: append-only business/security event record.
- Entitlements: server-enforced plan limits, never UI-only gates.

### Database model — target

Existing tables remain the baseline: `workspaces`, `users`, `memberships`, `sessions`, `leads`, `connectors`, `oauth_connections`, `api_keys`, `audit_log`, `invites`, `workflows`, `workflow_runs`, `notifications` and related billing/settings tables.

Add only after a migration and use-case are approved:

- `contacts`, `companies`, `deals`, `pipelines`, `pipeline_stages`
- `activities`, `tasks`, `notes`, `tags`, `record_tags`
- `custom_field_definitions`, `custom_field_values`
- `conversations`, `messages`, `message_events`, `communication_consents`
- `webhook_deliveries`, `integration_sync_state`
- `outbox_events`, `idempotency_keys`, `automation_versions`

Every business-owned row must have a workspace scope. Foreign keys, uniqueness, checks and delete behavior must be deliberate. Indexes should follow actual query predicates and measured query plans.

### API conventions

- Version external APIs (for example `/api/v1`) before promising long-term partner compatibility.
- Use consistent error envelopes and stable error codes.
- Validate every body, query and path parameter with Zod.
- Use cursor pagination for growing collections; retain offset only where it is safe and bounded.
- Use idempotency keys for imports, webhook intake, message sends and payment operations.
- Use transactions for related writes; use an outbox for external side effects.
- Never expose database errors, provider tokens or internal stack traces to clients.

## 8. Security and privacy architecture

1. Rotate the database credential exposed in chat and update Railway through its secret UI; never commit it or paste it into chat again.
2. Verify the exact Supabase Connect URL, project reference, username, port and SSL mode. The shared Session Pooler on port 5432 is appropriate for a persistent Railway backend on IPv4; the project-provided Connect dialog remains the source of truth.
3. Create a least-privilege application database role only after the required schema grants and tenant isolation strategy are tested. Keep migration/admin credentials separate from runtime credentials.
4. Review `anon` / `authenticated` grants on exposed schemas. RLS enabled without policies is not a complete access-control design.
5. Because the current app uses its own session table rather than Supabase Auth JWTs, do not paste generic `auth.uid()` policies onto it. Decide and test a compatible tenant policy strategy before changing runtime roles.
6. Test cross-workspace reads, writes, exports, imports, webhook keys, workflow runs, background jobs and platform-admin routes.
7. Prevent SSRF in webhook actions: reject non-HTTPS, localhost, private, link-local, multicast and reserved destinations; validate redirects and DNS results; use strict timeouts and response-size limits.
8. Add webhook HMAC signatures, timestamp windows, replay protection and secret rotation.
9. Keep secrets server-side, encrypted at rest where stored, masked in UI, excluded from logs and exports, and revocable.
10. Use rate limits for login, reset, invite, public intake and AI usage. Alert when Redis/shared limiting is unavailable.
11. Add data export, account/workspace deletion, retention policies and privacy controls.
12. Run dependency, static security, secret and OWASP-oriented scans on every release.

## 9. Reliability, performance and operations

- Database pool sizing must respect Supabase connection limits and Railway replica count.
- Keep pool connections bounded; set connection, statement and idle-in-transaction timeouts.
- Measure query plans before adding or removing indexes.
- Use cursor pagination and avoid N+1 queries.
- Cache only derived/read-heavy data with explicit invalidation; never cache tenant data without tenant-scoped keys.
- Use a transactional outbox for outbound messages and webhooks.
- Retries require idempotency and exponential backoff with jitter; permanent failures go to a dead-letter state.
- Add request IDs, structured logs and per-integration delivery metrics.
- Health endpoints: public liveness is minimal; detailed readiness and DB role information require operator authorization.
- Backups need scheduled verification and an isolated restore drill.
- Keep a rollback plan for application releases and additive database migrations.

## 10. Delivery roadmap and gates

### Phase 0 — recover and secure production (P0)

- Rotate the exposed Supabase password.
- Replace Railway `DATABASE_URL` with the newly rotated secret from Supabase Connect.
- Verify database connectivity from the deployed Railway process.
- Verify the runtime role and connection pool; preserve the existing encryption key.
- Confirm existing owner account, workspace and data before any migration.
- Run the production audit and smoke tests.

**Exit gate:** `/api/health` reports PostgreSQL reachable; authenticated sign-in and a read-only workspace query work; no data was dropped.

### Phase 1 — correctness and security hardening

- Read-only workflow previews; explicit run-now flow.
- Authenticated operator health diagnostics.
- SSRF-safe outbound webhook adapter.
- Shared rate-limit failure policy.
- Database role/grants/RLS design and cross-tenant test suite.
- Migration checks, FK index review, backup/restore drill.
- Reconcile stale documentation with current code.

**Exit gate:** CI green; tenant-isolation tests pass; no accidental side effects from preview; restore is demonstrated.

### Phase 2 — premium experience and CRM core

- Design tokens, typography, navigation, responsive shell and accessible components.
- Today command centre and inbox UX.
- First-class contacts, companies, deals and activity timeline.
- Saved views, bulk actions, custom fields and import mapping.
- Reports with drill-down and verified formulas.

**Exit gate:** end-to-end create → assign → contact → follow-up → move pipeline → close → report flow passes on mobile and desktop.

### Phase 3 — integrations and durable automation

- Official provider OAuth and webhook verification.
- Integration health, sync cursor and reconnect flows.
- Transactional outbox, idempotent sends and delivery status.
- Workflow versioning, preview, explicit run, retries and dead-letter queue.

**Exit gate:** each enabled integration passes a live test with the owner's credentials; retries do not duplicate external actions.

### Phase 4 — AI assistance and advanced intelligence

- Explainable lead scoring and summaries.
- AI drafts and next-best-action recommendations.
- Natural-language search scoped to the current workspace.
- AI-assisted workflow creation with review and approval.
- Usage budgets, provider routing and audit trail.

**Exit gate:** AI output is grounded in authorized CRM records, user-editable, measurable and never silently performs consequential actions.

### Phase 5 — enterprise readiness

- Advanced roles, field-level permissions and audit exports.
- SSO only when an enterprise requirement justifies it.
- Multi-currency, localization and configurable retention.
- Load testing, incident playbooks, security review and recovery exercises.
- Usage-based billing only after metering and reconciliation are correct.

**Exit gate:** independently reviewed security posture, capacity evidence, restore evidence and complete operational runbooks.

## 11. Testing strategy

### Automated

- Unit tests for validation, workflow conditions, permissions, normalization and scoring.
- Integration tests against an isolated PostgreSQL database.
- Tenant-isolation tests for every tenant-owned API and export.
- Auth tests: signup, login, logout, reset, MFA, expiry, revocation and invites.
- API tests: lead CRUD, filters, pagination, import/export, reports and billing entitlements.
- Webhook tests: invalid signature, replay, duplicate delivery, timeout, retry and SSRF destination rejection.
- Workflow tests: preview never calls the executor; confirmed execution records each side effect and idempotency key.
- Migration tests: fresh install and upgrade from the previous schema.
- Browser E2E: onboarding through a closed-won deal and report drill-down.
- Accessibility: keyboard-only flows, contrast, focus, labels and screen-reader checks.

### Manual release checklist

- Android Chrome and desktop Chrome/Firefox/Safari.
- Small screen and tablet layouts.
- Slow network, offline/online recovery and session expiry.
- Large CSV, duplicate imports and partial failures.
- Provider token expiry and reconnect.
- Backup restore and application rollback.
- Confirm no fake data or unconfigured feature appears as live.

## 12. Product success metrics

Instrument these only after definitions and data quality are verified:

- Time from lead arrival to first human response.
- Percentage of leads with an owner and next action.
- Follow-up completion rate.
- Lead-to-qualified and qualified-to-won conversion.
- Median time in each pipeline stage.
- Duplicate rate and failed import rate.
- Automation success, retry and duplicate-side-effect rate.
- Integration uptime and webhook delivery latency.
- Weekly active teams and meaningful user actions.

Do not set arbitrary growth targets until a baseline exists.

## 13. Research notes and references

Research reviewed on 14 December 2026. Vendor feature pages are useful for capability benchmarking, not proof that every feature is needed.

- CIO, **7 CRM trends for 2026** — CRM is shifting from recordkeeping to controlled, action-oriented workflows; unified customer context, governance and multi-agent observability matter: https://www.cio.com/article/1255983/customer-relationship-management-crm-trends.html
- Zoho / LinkedIn India SMB growth report — its own product data reports increased workflow automation and WhatsApp use among SMB customers; treat as vendor-reported evidence, not a neutral market census: https://www.zoho.com/sites/zweb/images/zoho_general_pages/zoholinkedin/india-smb-growth-report-zoho-linkedin.pdf
- HubSpot CRM feature overview — useful baseline for contacts, deals, tasks, pipeline, import and reporting: https://www.hubspot.com/Products/CRM
- Freshsales feature overview — useful benchmark for activity timelines, assignment, sales sequences, WhatsApp, custom fields and reporting: https://www.freshworks.com/crm/features/
- Zoho CRM feature overview — useful benchmark for lead capture, workflow automation, cadences and omnichannel: https://www.zoho.com/crm/features.html
- Supabase database connection guide — distinguishes direct, session pooler and transaction pooler modes; shared session pooler uses port 5432 and is suitable for persistent IPv4-only backends: https://supabase.com/docs/guides/database/connecting-to-postgres
- Supabase RLS guide — policies and grants are separate controls; enabled RLS alone is not sufficient: https://supabase.com/docs/guides/database/postgres/row-level-security
- OWASP Multi-Tenant Security Cheat Sheet — ordinary tenant request paths must not use superuser or BYPASSRLS roles: https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html

---

## Execution rule

Work in small reviewable pull requests. Every PR must state: problem, exact behavior change, migration impact, tests run, tests not run, rollback plan and production verification evidence. Do not merge or deploy a change whose critical tests have not passed. Do not call the product "100% working" or "enterprise ready" until every release gate above has evidence.
