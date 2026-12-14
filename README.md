# LEads

Every lead in one place, whatever it came from. A client creates a workspace, connects a source,
and leads land in one inbox with the source attached. Multi-tenant, Postgres, no demo mode.

```
npm install
cp .env.example .env.local        # fill DATABASE_URL + ENCRYPTION_KEY
npm run build && npm run start
npm run audit http://127.0.0.1:3000
```

---

## Pages

| Public | |
| --- | --- |
| `/` | product overview, sources, Terms and Privacy links |
| `/help` | five-step getting started, plus the curl to post a lead |
| `/signup`, `/login` | workspace creation and sign-in |
| `/join/[token]` | accept a team invite |

| Workspace (`/app/*`, sidebar) | |
| --- | --- |
| `/app` | inbox — table on desktop, cards on mobile, lead drawer, CSV import, export |
| `/app/pipeline` | one column per stage, move a lead forward, lost asks for a reason |
| `/app/reports` | conversion by stage, win rate by source, median close, speed to lead, idle leads, loss reasons |
| `/app/leads/[id]` | full lead page: edit stage, value, notes, loss reason, and the raw payload that arrived |
| `/app/connectors` | six sources, create, send a test lead, copy the intake URL, disconnect |
| `/app/team` | members, roles, invite links, cancel an invite |
| `/app/settings` | API keys and the audit log |

## What it is

| | |
| --- | --- |
| **Workspaces** | Each business gets one. Tenant-owned data access is scoped in server-side application queries using workspace identity from the authenticated session, never a workspace id trusted from the request body. Database-level RLS is not the current isolation boundary. |
| **Sources** | Webhook (any form), CSV import, manual entry, Google Sheets, Meta lead ads, WhatsApp Cloud API |
| **Inbox** | One table, stage pipeline (new → contacted → qualified → won/lost), value, search, source badge |
| **Dedupe** | `(workspace_id, external_id)` is unique, so a retried webhook cannot create a second lead |
| **Audit log** | Sign-ins, connector changes, key events, lead changes — written on every security-relevant action |
| **Lead drawer** | Click any row: full record, copy phone/email, change stage and value, write notes (saved on blur), call, delete |
| **Export** | `GET /api/leads/export` — the filtered view as a CSV, session-authenticated, capped at 5,000 rows |
| **Connector self-test** | "Send a test lead" posts to the connector's own public URL, so what you test is the exact path a real submission takes |
| **Pagination** | 50 at a time with a running total, so a 3,000-lead workspace still loads instantly |
| **Mobile** | Below 640px the table becomes a card list — no horizontal scroll |

## What is real, and what needs your credentials

Three connectors work with **zero third-party setup**: webhook, CSV import, manual entry. Create one
and the intake URL is live immediately.

Google Sheets, Meta lead ads and WhatsApp need **your own app credentials** from those platforms —
`GOOGLE_CLIENT_ID`/`SECRET`, `META_APP_ID`/`SECRET`, `WHATSAPP_VERIFY_TOKEN`. The dashboard names
exactly which variable is missing instead of pretending the connector works. Nobody can issue those
credentials for you; that is a KYC step on Google's and Meta's side, not a coding gap.

## Security — the specific controls

Full list with reasoning in `docs/security.md`. In short:

- Passwords: **scrypt** (N=32768, r=8, p=1), 16-byte per-user salt, constant-time compare
- Sessions: 256-bit CSPRNG token, only the **SHA-256 hash** stored, `httpOnly` + `Secure` + `SameSite=Lax`,
  12-hour idle window and 30-day absolute cap, deleted on logout
- Connector credentials: **AES-256-GCM**, fresh 96-bit IV per record, AAD bound to
  `workspaceId|connectorId` — a ciphertext copied to another row or workspace fails to decrypt
- Tokens are **never returned by any API**. Only the OAuth callback touches the plaintext
- CSRF: `SameSite=Lax` plus an Origin check on every mutating route
- Rate limits on auth (10 per 10 min per IP) and intake (60 per minute per key)
- Headers: CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy,
  COOP/CORP, `X-Powered-By` removed
- Authorization is checked in **every route handler**, not in middleware — middleware-only auth was
  bypassable in Next.js (CVE-2025-29927)
- No in-memory fallback: without `DATABASE_URL` the app returns a clean `503` rather than pretending
  to store leads

### The one weakness, stated plainly

The CSP allows `'unsafe-inline'` for scripts, because Next's runtime injects inline bootstrap code.
That weakens XSS defence. The fix is a nonce-based CSP via middleware; it is not on yet because it
needs testing against every page before it ships. `docs/security.md` has the exact patch.

## Audit

`npm run audit` runs 53 checks and exits non-zero on any failure:

- 13 cryptographic: hashing round-trip, wrong password rejected, salted, no plaintext leak, envelope
  seal/open, **AAD mismatch rejected across workspace and across connector**, tamper detection,
  fresh IV per seal, API key entropy, hash irreversibility
- 27 HTTP: nine endpoints refusing anonymous reads (including reports, team and the lead detail route), every workspace route redirecting an anonymous visitor to sign-in **and serving the login form instead of the protected body**, invite acceptance requiring a session (including the CSV export and the connector
  self-test), cross-origin write refused, unknown intake refused, malformed JSON → clean 400, weak
  signup → field errors, six security headers, no `X-Powered-By`, pages rendering without leaking
  the session cookie

## Production

`docs/production.md` is the checklist: what is done, the six things only you can do, and what is
deliberately not built. The short version:

- `lib/env.ts` refuses to boot half-configured
- email delivery is disabled; signup activates accounts directly, and password-reset email cannot currently be sent
- rate limits move to Redis when `REDIS_URL` is set
- the CSP uses a per-request nonce — `script-src` no longer allows inline
- 401 always comes before 503, so an anonymous caller learns nothing about your setup
- `docker compose up --build` gives you Postgres and the app locally in one command

## Legal and privacy

Public pages: `/terms` (Terms of Service) and `/privacy` (Privacy Policy). Signup requires acceptance of the Terms and acknowledgement of the Privacy Policy. These are pilot notices and still require operator identity/contact details and jurisdiction-specific legal review before commercial onboarding.

## Deploy

**Railway + Supabase (recommended production setup)** — see `docs/deploy-railway.md`. Railway runs the app; Supabase stores persistent PostgreSQL data. Use the Supabase Session Pooler URI, keep a stable `ENCRYPTION_KEY`, apply schema migrations before deployment, and set `SCHEMA_MANAGED_EXTERNALLY=true`. The bundled-Postgres Docker image remains available for a single-instance self-contained deployment.

**Anywhere else with a Postgres** — set `DATABASE_URL`, `ENCRYPTION_KEY` (`openssl rand -base64 32`)
and `APP_URL`. `render.yaml` and the same `Dockerfile` work; `db/schema.sql` is idempotent.

**Locally with Docker** — `docker compose up --build`.

Rotating `ENCRYPTION_KEY` invalidates every sealed credential: users reconnect their OAuth sources.
That is the intended behaviour, not a bug.
