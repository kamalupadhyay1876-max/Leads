# Production checklist

This document reflects the current implementation. Re-run the checks after every production release.

## Implemented controls

| Area | Current behavior |
| --- | --- |
| Runtime configuration | `DATABASE_URL` and `ENCRYPTION_KEY` are required; `APP_URL` is used for canonical links and OAuth redirects. `DATABASE_URL_LEAST_PRIVILEGE` is preferred when configured. |
| Passwords | scrypt password hashing with per-user salts. |
| Sessions | Opaque random tokens; only hashes are stored. Cookies are HttpOnly, Secure in production and SameSite=Lax. |
| Email verification | Signup requires a configured mail transport. Accounts are removed if verification mail cannot be delivered. Login refuses unverified accounts. |
| Password reset | Single-use, hashed, 30-minute tokens; generic responses; all existing sessions are revoked after a successful reset. Tokens are never returned by public endpoints. |
| MFA | TOTP and one-time recovery codes are implemented. TOTP secrets are encrypted at rest. |
| Rate limits | Atomic Redis Lua limiter when `REDIS_URL` is configured; configured Redis failure is fail-closed. Without Redis, a bounded in-process fallback is used and is suitable only for one app replica. |
| Request bodies | Streaming bounded readers protect JSON, form-data and raw webhook payloads. |
| Tenant isolation | Workspace context is derived from the authenticated session and enforced in server-side queries. |
| Connector credentials | AES-256-GCM encryption with workspace/connector-bound associated data. |
| CSRF and headers | Origin guard for mutating browser requests; security headers and per-request nonce CSP. |
| Outbound requests | HTTPS-only pinned outbound client, public-address validation, no redirects, request size and timeout bounds. |
| Errors | Stable JSON error boundary; internal errors are logged without exposing SQL or secrets to clients. |
| Database | PostgreSQL 17.12. Supabase `anon`/`authenticated` have zero application-table grants. Current production still uses the legacy `postgres` login (BYPASSRLS + CREATEROLE + CREATEDB); a restricted `leads_runtime` role pair is provisioned but not active until its login password and Railway `DATABASE_URL_LEAST_PRIVILEGE` are configured. |

## Required before public customer onboarding

1. Configure a verified transactional email transport:
   - Resend Free currently includes 3,000 emails/month, 100/day and 3 sender domains. Add `RESEND_API_KEY` and a verified `MAIL_FROM` such as `LEads <no-reply@yourdomain.com>` in Railway. You must control the sender domain and publish its DNS verification records; the free plan does not give you a free domain. See [Resend pricing](https://resend.com/pricing).
   - Or use a trusted HTTPS mail relay via `MAIL_WEBHOOK_URL`.
2. Set `APP_URL` to the exact HTTPS production origin.
3. Test signup, mailbox verification, login, password reset, session revocation and MFA using a disposable test account.
4. Use the existing `leads_runtime_login` password already stored in your password manager. A password hash is already present in Supabase; do **not** rotate it again if you still have the original value. Only if it was never saved or is irretrievably lost, set a new unique password once in Supabase SQL Editor and store it immediately (never paste it into chat or a GitHub issue):
   ```sql
   ALTER ROLE leads_runtime_login WITH PASSWORD '<new unique password from your password manager>';
   ```
   Then add `DATABASE_URL_LEAST_PRIVILEGE` in Railway using this format (replace only the password):
   `postgresql://leads_runtime_login.qczicmuuwctjslhukrbi:<PASSWORD>@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require`
   Confirm the health endpoint works; the application verifies the active role. Keep the old `DATABASE_URL` only as a rollback path until verification is complete.
5. Configure shared Redis before adding more than one app replica. Upstash Redis Free currently includes one database, 250 MB, 10 GB monthly bandwidth and 500,000 commands/month; it is suitable for a small pilot, not an SLA-backed high-availability deployment. Set `REDIS_URL` and `REDIS_TOKEN` in Railway, and confirm the endpoint supports `EVAL`. See [Upstash Redis pricing](https://upstash.com/pricing/redis).
6. Configure the R2 backup secrets and `BACKUP_ENABLED=true` as described below. Then perform a restore into a separate database and record recovery time. A verified uploaded archive is not the same as a verified restore.
7. Verify provider OAuth/webhook credentials and callback URLs using authorized test accounts.
8. Run cross-workspace negative tests for every read, write, import, export, webhook and admin operation.
9. Confirm the repository is private if the source is intended to remain confidential.

## Repository automation

The CI gate is consolidated in `.github/workflows/ci.yml` and runs on Node 24 with immutable SHA-pinned first-party actions. It also downloads the MIT-licensed Gitleaks CLI, verifies its SHA-256 digest and scans full Git history. The old duplicate CI and one-time stale-file cleanup workflows were removed. The mobile ZIP extraction workflow is manual-only, rejects unsafe archive paths and opens a pull request rather than pushing directly to `main`.

## Automated off-site backups (free-first)

The repository includes `.github/workflows/backup.yml`. It runs daily at 02:15 UTC or manually from GitHub Actions. It:
- uses the PostgreSQL 17 client against the Supabase PostgreSQL 17 database;
- dumps only the LEads `public` schema (the app does not use Supabase Auth/Storage tables);
- verifies the archive with `pg_restore --list`;
- enforces TLS certificate verification using `DATABASE_CA_CERT_BASE64`;
- uploads to a private Cloudflare R2 bucket, downloads the object again and compares/verifies the remote copy;
- deletes plaintext temporary files from the ephemeral runner.

R2 encrypts objects at rest with AES-256 and protects transport with TLS. Keep the bucket private; never enable public access. See [R2 data security](https://developers.cloudflare.com/r2/reference/data-security/).

### One-time owner setup

1. Create a Standard R2 bucket, e.g. `leads-backups`. Leave public access disabled.
2. Create bucket-scoped S3 credentials with only the access needed for that bucket.
3. In GitHub: **Settings → Secrets and variables → Actions**, add these repository secrets:
   - `DATABASE_URL_LEAST_PRIVILEGE` (preferred after the restricted DB role is activated; use `DATABASE_URL` only as a temporary fallback);
   - `DATABASE_CA_CERT_BASE64` (copy the existing CA certificate variable from Railway);
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.
4. Add an R2 lifecycle rule for prefix `leads/` to expire objects after 14 days. This bounds storage use.
5. Add the repository Actions variable `BACKUP_ENABLED=true` only after all secrets and the bucket lifecycle rule are configured. The scheduled job stays skipped until this switch is enabled.
6. Run **Actions → LEads database backup → Run workflow** once. Confirm the workflow reports that the remote archive was downloaded and verified.

Cloudflare's current Standard free allowance is 10 GB-month storage, 1 million Class A operations and 10 million Class B operations per month, with no egress charge. Usage beyond the allowance can incur charges; monitor usage. See [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

**Important limitation:** the workflow proves that a remote archive is readable and byte-identical to the uploaded dump. It does not yet perform a full restore into a separate Supabase project. The database role bootstrap is preserved in `db/roles/production-runtime.sql`; after a restore, run that file as the database admin, set a fresh password for `leads_runtime_login`, then validate the application and tenant isolation. Complete and document that restore drill before treating disaster recovery as verified. The local `scripts/backup.mjs` also writes plaintext archives, but enforces 0700 directory and 0600 file permissions; use only a private persistent encrypted volume for local copies.

## Single-replica vs scaled deployment

- One replica without Redis: process-local rate limiting; counters reset on restart.
- Multiple replicas: configure shared Redis first. Do not treat the in-memory fallback as distributed protection.
- If Redis is configured but unavailable, requests protected by the limiter fail closed rather than silently weakening limits.

## Five-minute smoke checks

```bash
curl -i https://YOUR_APP/api/health
npm run audit https://YOUR_APP
```

Then exercise signup and verification with a disposable mailbox, sign in, create/update/delete a test lead, import/export a CSV, check workspace boundaries, test password reset and MFA, and clean up the test account and records.

## Known operational limits

- A private R2 backup workflow is included but remains disabled until owner secrets and `BACKUP_ENABLED=true` are configured; the full restore drill is still outstanding.
- Email and Redis are external services and require operator-provided credentials.
- Until the restricted login is activated, Railway still connects as the elevated `postgres` role. Tenant isolation is therefore enforced by application queries and tests; do not claim database-enforced tenant isolation.
- A full penetration test, independent security certification and production disaster-recovery exercise have not been completed merely by passing CI.

## Supabase-backed Railway deployment

Apply and verify database migrations before deploying. Set `SCHEMA_MANAGED_EXTERNALLY=true` when migrations are managed outside the web process. Use the Supabase Session Pooler URI where IPv4 connectivity requires it. Keep TLS certificate verification enabled and preserve the existing encryption key unless you have a planned connector re-encryption/reconnection procedure. See [deploy-railway.md](./deploy-railway.md).
