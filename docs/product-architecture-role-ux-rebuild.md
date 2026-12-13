# LEads Product Architecture, Role Separation & UX Rebuild

Status: research and implementation blueprint for the premium redesign
Target branch: `design/luxury-minimal-ux`
Baseline: `main` at `2d0f3cedbc6e672bc167c0a3534b5ba2a421ec44`

## 1. Research findings from the current codebase

This is a structural product problem, not only a styling problem.

1. `app/platform/layout.tsx` currently wraps the platform area in the tenant `AppShell`. The platform operator therefore inherits workspace navigation and shell behaviour.
2. `app/platform/page.tsx` is a single mixed screen for business status, manual UPI review, audit events, and UPI settings. It is not a complete platform operations console.
3. `lib/auth.ts#getSession` resolves a session through an INNER JOIN to an active workspace membership. A platform operator without a workspace cannot obtain the normal session object.
4. `app/api/auth/route.ts` login currently selects users through a membership join. Platform-only users cannot sign in.
5. The current first-account flow (`/api/auth` signup) creates a user + workspace owner. The separate `/api/platform/bootstrap` endpoint only promotes an already signed-in user into `platform_admins`. This conflates instance bootstrap with tenant-owner onboarding.
6. Platform roles (`super_admin`, `support`) already live in a separate `platform_admins` table; workspace roles (`owner`, `admin`, `member`) live in `memberships`. Keep these two role domains separate.
7. The current workspace shell shows a Super Admin link but shares the same navigation, user chrome and page container.
8. The existing platform API exposes summary/workspaces/payments, workspace status changes, UPI settings and an audit endpoint. It does not yet provide complete plan catalogue, platform user administration, integration operations, usage controls or platform health surfaces.
9. Business signup already has a separate email-verification flow. Preserve it; do not reuse the private platform bootstrap form for customers.

## 2. Product principles

- One product, two distinct control planes: platform operations and customer workspace operations.
- A platform role is not a workspace role. Super Admin access must never be inherited from workspace ownership or membership.
- A workspace admin must never gain platform-wide access by changing a workspace ID, URL, role field or client-side state.
- The server is the source of truth for identity, active workspace, role and permissions.
- Deny by default; check authorization on every API and server action; audit privileged changes.
- Keep tenant queries scoped to a server-verified workspace. Cross-tenant reads/writes must be explicit, privileged, narrowly scoped and audited.
- Design the happy path first, then loading, empty, error, pending, disabled and mobile states.
- Avoid fake metrics, decorative gradients, glassmorphism, emoji navigation, excessive cards, unnecessary animation and invented customer activity.
- A calm visual hierarchy: warm ivory, charcoal, restrained brass accent, readable typography, fine borders and consistent spacing.

## 3. Identity and access model

### Platform identity
- `platform_admins` remains the platform role source.
- Initial Super Admin is provisioned once through a dedicated, one-time setup flow using a server-side bootstrap secret.
- The initial platform operator can be a platform-only user with no customer workspace.
- Once claimed, public setup is permanently closed. Additional Super Admin / Support accounts are invited only by an existing Super Admin.
- Support receives explicit, limited permissions; it is not a second Super Admin.
- Platform login routes to the platform console, not a workspace.

### Workspace identity
- `memberships` remains the workspace role source.
- Owner: workspace ownership, billing, member/role management and all workspace settings.
- Admin: day-to-day workspace administration, team management within allowed policy, integrations and automations; cannot access platform console.
- Member: assigned operational work only; no billing, team-role changes or sensitive integration secrets by default.
- A user may belong to multiple workspaces; switching workspace changes only the tenant context, never the platform role.

### Recommended authorization shape
- Introduce a workspace-independent authenticated identity/session resolver.
- Keep a separate workspace-session resolver that requires an active workspace membership.
- Keep a separate platform-admin resolver that checks `platform_admins` from the identity, not from workspace membership.
- Centralize permission helpers and route guards. Do not rely on hiding buttons or client navigation.
- Add authorization-matrix tests for every role x resource x action and cross-tenant negative tests.

## 4. First-time platform setup and login flow

1. Instance owner opens `/setup/platform` while no platform administrator exists.
2. Setup screen explains this is a one-time LEads platform-owner account, not a customer workspace.
3. User enters name, email, strong password and the private setup code stored only in Railway Variables.
4. Server validates rate limit, setup secret and password; then takes a PostgreSQL advisory transaction lock.
5. In one transaction, server verifies that no platform admin exists, creates the user, inserts the `platform_admins` row as `super_admin`, and records a bootstrap audit event.
6. Create a normal secure session without requiring a workspace membership; redirect to `/platform`.
7. Any later visit to setup returns a closed state. No public endpoint should reveal the bootstrap secret or allow another claim.
8. Future platform users are invited from Platform → Team & Access, with role, expiry and audit record.
9. Workspace customers continue through `/signup` → email verification → workspace owner creation → workspace onboarding.

### Existing installation migration
- Do not delete or recreate current users, sessions, workspaces or tenant data.
- Provide a controlled one-time upgrade path for the existing trusted instance owner to claim the initial platform role, using the existing server bootstrap secret and a transaction lock.
- If the existing owner account is used, keep its workspace owner membership separate from its platform role. The two capabilities remain independently authorized.
- If a separate platform-only account is preferred, create it through the dedicated setup flow; do not require a fake workspace.

## 5. Navigation and page architecture

### Platform console (separate shell, separate routes)
- Overview: platform health, tenant counts, subscription state, pending reviews, recent security events.
- Businesses: searchable/paginated workspace directory, lifecycle, plan, owner, status, creation date.
- Users & access: platform operators, support roles, invites, account disable/revoke sessions.
- Plans & billing: plan catalogue, pricing, feature entitlements, subscription status, payment requests, manual UPI verification.
- Integrations: Meta app configuration status, email provider, AI provider, worker/scheduler health; show configured/missing without exposing secrets.
- Usage & limits: workspace-level usage, quotas, rate-limit state and overage/abuse signals.
- Operations: queue health, failed jobs, webhook health, service incidents and maintenance notices.
- Audit & security: append-only platform audit view, filters, actor, action, target, time, reason.
- Settings: brand, billing merchant details, security policy and platform configuration status.

### Workspace console (tenant shell only)
- Home / Inbox: new and active leads, conversations needing action, tasks due.
- Leads: searchable list, filters, detail, assignment and lifecycle.
- Pipeline: clear stage-based view and value/next action.
- Automations: assistants, templates, WhatsApp/Instagram connections, testing, activation readiness, pause controls.
- Integrations: lead sources and channel connections.
- Team: members, invites, workspace roles.
- Reports: useful operational metrics, clearly labelled date range and source.
- Billing: current plan, invoices/UPI requests, payment status and upgrade.
- Settings: business profile, preferences, API keys, security and audit.

Members see only the modules and actions permitted by their workspace permissions. Owner/admin controls are not mixed with platform controls.

## 6. Workspace onboarding journey

1. Public landing → Create workspace.
2. Enter name, business email, business name and password.
3. Verify email; expired or used links receive clear recovery.
4. Create workspace and owner membership atomically.
5. Welcome screen asks for business type and a small number of useful setup details.
6. Create workspace profile and choose a business template.
7. Add/import first leads or connect one lead source.
8. Connect WhatsApp and/or Instagram only when the owner is ready; clearly explain Meta permissions and pending app-review requirements.
9. Configure assistant profile and FAQs; preview replies without sending.
10. Run a test; show readiness checklist; require explicit activation.
11. Invite teammates; assign roles.
12. Billing is a clear, separate step. Manual UPI reference is pending until verified against bank credit; never treat UTR submission alone as payment proof.

Use a setup checklist with saved progress and a persistent “continue setup” state. Do not block core CRM use merely because optional channels are not connected.

## 7. Visual system and interaction rules

- Palette: warm ivory background, clean off-white surfaces, charcoal text, muted brass as a small accent, restrained semantic success/warning/error colours.
- Typography: one clear sans family for product UI; deliberate weights and line heights; no huge marketing typography inside dashboards.
- Layout: consistent max-width, 12-column desktop grid, compact but breathable sections, predictable page header and action placement.
- Components: one button hierarchy, one input system, one table pattern, one status badge system, one empty-state pattern, one confirmation dialog pattern.
- Navigation: desktop sidebar for each control plane; mobile compact top bar + scrollable or drawer navigation; never render platform navigation inside workspace navigation.
- Data: real data only. Empty states explain next action; skeletons only while loading; errors state what failed and how to retry.
- Tables: search, filters, sort, pagination, row actions and responsive mobile presentation.
- Forms: grouped by task, inline validation, explicit save state, unsaved-change handling.
- Destructive actions: confirmation with target and consequence; reason required for suspend/close/role changes; audit every privileged mutation.
- Accessibility: keyboard focus, semantic headings, labels, contrast, touch targets, reduced-motion support.

## 8. Execution phases

### Phase 0 — Stabilize the visual foundation
- Keep PR #13 isolated; do not deploy it before CI and browser checks.
- Consolidate duplicate/overlapping CSS tokens and remove contradictory colours.
- Apply shared page headers, spacing, surfaces, forms, tables and states.

### Phase 1 — Identity and role separation (highest priority)
- Add workspace-independent identity resolution and platform-only sessions.
- Separate platform and workspace route guards/layouts.
- Build one-time first Super Admin setup and existing-installation claim migration.
- Fix login redirects based on verified server identity.
- Add platform operator invitation and session revocation.
- Add permission matrix and server-side tests.

### Phase 2 — Separate shells and navigation
- Create PlatformShell and WorkspaceShell with distinct menus and context.
- Build platform route groups and workspace route groups.
- Remove the mixed Super Admin link from tenant navigation except for a deliberate, permission-checked “Open platform console” switch for accounts that independently hold both roles.

### Phase 3 — Page-by-page UX rebuild
- Platform: overview, businesses, users/access, plans/billing, integrations, usage, operations, audit, settings.
- Workspace: home/inbox, leads, pipeline, automations, integrations, team, reports, billing, settings.
- Standardize responsive tables, filters, detail drawers/pages, empty/loading/error states and confirmations.

### Phase 4 — Operational completeness
- Add pagination and search to all large admin lists.
- Add explicit plan entitlements and server-side quota checks.
- Add safe workspace suspension/closure workflows with session/API-key revocation and clear recovery rules.
- Add queue/scheduler visibility and operational alerting.
- Improve export/deletion/retention and backup/restore procedures.

### Phase 5 — Verification and release
- Unit tests for identity, permissions and role routing.
- Integration tests for bootstrap race conditions, invite expiry, account disable, session revocation and workspace switching.
- Tenant-isolation tests with two workspaces across leads, conversations, secrets, audit, API keys and queued events.
- Platform-vs-workspace authorization matrix tests.
- Build/type/lint/security smoke CI.
- Browser QA at desktop and Android-sized viewports for all key journeys.
- Deploy to staging/preview, smoke-test, then production; preserve rollback path.

## 9. Acceptance criteria

- A brand-new instance can create exactly one first Super Admin without creating a customer workspace.
- Setup cannot be claimed twice, even under concurrent requests or multiple Railway replicas.
- A platform-only Super Admin can log in and use the platform console.
- Workspace owners/admins/members cannot access platform routes or platform APIs.
- A platform role does not automatically grant workspace data access; entering a customer workspace requires an explicit membership or separately audited support workflow.
- Workspace routes cannot operate without verified membership in the active workspace.
- Every platform-wide mutation records actor, target, reason and timestamp.
- Platform and workspace navigation are visually and structurally distinct.
- Every page has consistent loading, empty, error, success and mobile states.
- No customer data, fake metrics, fake testimonials or decorative AI-style visuals are introduced.

## 10. Research references

- OWASP Multi-Tenant Application Security: https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html
- OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- OWASP Developer Guide — Enforce Access Controls: https://devguide.owasp.org/en/04-design/02-web-app-checklist/07-access-controls/
- AWS SaaS Lens — Tenant Isolation: https://wa.aws.amazon.com/saas.question.SEC_2.en.html
- AWS SaaS Lens — Identity and Access Management: https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/identity-and-access-management.html

## 11. Implementation status (current branch)

Implemented in the current working branch; not yet merged or deployed:

- Dedicated platform-only identity resolver, independent from workspace membership.
- Workspace session resolver still requires an active membership and chooses the session's active workspace safely.
- Account-level login supports platform-only Super Admin users and routes Super Admin to the platform console.
- New one-time `/setup/platform` flow creates a Super Admin user without creating a customer workspace; requires a 32+ character server-side `BOOTSTRAP_TOKEN`, rate limiting and an advisory transaction lock.
- Existing trusted workspace owner migration flow at `/setup/platform/claim`; it shares the same advisory lock and is rate-limited.
- Legacy mixed first-admin signup route now returns a retirement response; old `/setup` redirects to the new dedicated setup route.
- `/platform` has a separate dark-rail PlatformShell and a server-side Super Admin layout guard.
- Workspace navigation hides owner/admin-only sections from members and moves the platform-console switch out of tenant navigation.
- Team, connectors, API-key, audit, billing and assistant-management APIs have additional role gates; owner-only billing is enforced in both page layout and API.
- Global Meta/email/Redis app credentials are now managed only by Super Admin and rendered in the platform console; workspace connector secrets remain tenant-scoped.
- The initial visual refresh uses warm ivory, charcoal and muted brass, with decorative landing-page glow removed.

Still required before merge/release:
- Run TypeScript, production build and security smoke audit against the complete branch.
- Add automated tests for the new identity resolver, first-admin race, platform-only login, existing-owner claim, workspace membership denial and role matrix.
- Browser-test all core journeys on desktop and Android-sized viewports.
- Finish platform modules for user/operator management, plans/entitlements, usage/limits, operations/queue health and full business detail pages.
- Complete page-by-page workspace redesign and audit every API route for role and tenant scope.
- Do not merge or deploy this branch until the above checks are reviewed.

Additional execution completed after the first status entry:

- Rebuilt the Super Admin overview into distinct business, payment review, audit, merchant billing and global integration sections, with local business search and status filtering.
- Added the missing platform audit-feed endpoint and exposed saved merchant settings to the platform overview.
- Added workspace page headings for Inbox, Integrations and Settings.
- Aligned Team UI with actual permissions: owner manages roles/removals, owner and admin can invite, admins can invite members only, and the UI no longer offers an unsupported owner-role assignment.
- Fixed stale pipeline/report lead links by adding a workspace lead-detail deep-link flow and ID filtering to the lead API.
- Added smoke-audit checks for platform route protection, legacy setup redirect, first-owner setup page and platform-only global credential endpoints.

Validation is still pending; these changes must not be represented as production-ready until a complete build and runtime tests pass.

Further role-boundary refinements:

- Workspace members no longer request admin-only API-key or audit data during normal inbox loading.
- Bulk CSV import and lead export are limited to workspace owners/admins in both UI and API; export events use a dedicated audit action.
- The platform setup and console routes are excluded from search indexing.
- Existing-owner claim login returns to the claim page using a fixed internal redirect allowlist.
- Workspace role labels now distinguish Workspace owner, Workspace admin and Member in the Team UI.

Platform operations modules now implemented in this branch:

- Super Admin user directory with search, workspace memberships, platform-role assignment/removal, account disable/enable, and session revocation on disable. Self-lockout and last-Super-Admin protections are enforced server-side.
- Platform plan catalogue display and audited subscription plan/status assignment per workspace.
- Tenant usage view with actual database counts for users, leads, conversations and automation events. These are informational counts, not quota enforcement.
- Automation operations view with queue counts, pending/failed/processed activity and recent failed events. It explicitly does not claim scheduler heartbeat or provider delivery reconciliation that is not yet implemented.

Additional platform operations:

- Added a manual failed-event requeue action. It only transitions events still marked failed, writes the requeue and platform audit record atomically, and requires a reason. The UI states that processing still depends on an available worker; this is not represented as a scheduler or provider-delivery fix.


Platform operations follow-through:

- Added Super Admin user directory API with workspace membership visibility, account enable/disable, platform-role assignment/removal, mandatory reason capture and audit events.
- Added safeguards against disabling the only active owner of a live workspace or removing/disabling the last active Super Admin.
- Added cross-tenant usage metrics for workspace users, leads, conversations and automation events. These are visibility metrics, not enforced quotas.
- Added queue health and failed-event inspection plus audited requeue controls for Super Admins.
- Added plan and subscription-status assignment (trialing, active, past due, pending, cancelled, suspended) with mandatory audit reason.
- Added explicit server-side reasons for workspace status changes and UPI payment rejection.
- Extended anonymous security smoke checks to the new platform user, usage, operations and retry endpoints.
- Improved active-section state in the platform navigation and made the plan editor manage both plan and subscription state.

Validation: the CI run for the first set of these API and audit changes passed dependency installation and TypeScript type-check; production build and smoke audit were still running at the last observation. Later commits require a fresh successful run before merge.
