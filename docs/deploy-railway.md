# Deploy LEads to Railway with Supabase PostgreSQL

Recommended production shape: Railway runs the Next.js application; Supabase owns persistent PostgreSQL data. Do not attach a Railway database volume in this mode.

## 1. Supabase database

1. Open the Leads Supabase project and confirm it is healthy.
2. Take or verify a restorable backup before changing the schema.
3. Inspect the current tables and records. Do not drop old tables or recreate the project.
4. Apply the reviewed, additive LEads schema migration. It adds missing app tables and columns, preserves existing records, and enables RLS on public tables.
5. Verify the resulting tables, columns, indexes, and row counts before deploying the new application.

For Railway, use Supabase Connect → Session pooler (port 5432) when Railway requires IPv4. Copy the exact pooler host shown by Supabase; do not guess the aws-N host index. The shared-pooler username includes the project ref. Never commit the connection string or database password to GitHub.

## 2. Railway variables

Set these on the Leads service in the production environment:

| Variable | Value |
| --- | --- |
| DATABASE_URL | Supabase Session Pooler URI, with the exact host and username from Connect |
| ENCRYPTION_KEY | Existing stable 32-byte base64 key; do not rotate it during deployment |
| APP_URL | Canonical public Railway URL |
| PLATFORM_ADMIN_EMAIL | Email of the existing platform owner account |
| SCHEMA_MANAGED_EXTERNALLY | true after the Supabase migration is verified |
| DATABASE_SSL_REJECT_UNAUTHORIZED | true |

Keep the existing ENCRYPTION_KEY. Rotating it makes previously sealed credentials unreadable. Do not replace DATABASE_URL until the target Supabase project and connection have been verified.

Optional integrations (REDIS_URL, RESEND_API_KEY, Google, Meta, WhatsApp) can be added later. The app reports missing integrations rather than pretending they are configured.

## 3. GitHub and Railway source

Connect Railway service Leads to kamalupadhyay1876-max/Leads, branch main. Keep one application replica unless the database connection and rate-limit strategy are explicitly designed for horizontal scaling. Railway should build the application from the repository and deploy the latest green commit.

## 4. First deployment verification

Check:

- /api/health: PostgreSQL reachable, encryption configured, database role not superuser.
- /signup and /login: existing account signs in; no duplicate account is created.
- /app: existing workspace and lead records are visible.
- /app/pipeline: stage updates persist after refresh.
- /app/reports: report totals match the database.
- Platform console: only the configured platform-admin account has access.

Run repository CI and the production audit after deployment. A green build alone does not prove database compatibility.

## 5. Rollback

If the new application fails, roll back the Railway deployment to the previous successful release. Keep the database migration additive and forward-compatible; do not restore an old database snapshot over live data unless a verified recovery is required.


## Supabase PostgreSQL TLS

For Supabase Session Pooler connections, set `DATABASE_CA_CERT_BASE64` to the base64-encoded contents of the public `prod-ca-2021.crt` certificate downloaded from Database Settings → SSL Configuration. Keep `DATABASE_SSL_REJECT_UNAUTHORIZED=true`. The app strips conflicting SSL query parameters from the URL and supplies the CA explicitly to node-postgres, preserving certificate-chain and hostname verification. Never work around certificate errors by setting `rejectUnauthorized=false`.
