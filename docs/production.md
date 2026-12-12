# Production checklist

What is done, what you must do, and what is deliberately not here.

## Done in this build

| Area | State |
| --- | --- |
| Configuration | `lib/env.ts` validates `DATABASE_URL` and `ENCRYPTION_KEY` and refuses to run half-configured |
| Auth | scrypt passwords, opaque 256-bit sessions stored as SHA-256, 12h idle / 30d absolute, rotation on login, server-side kill on logout |
| Password reset | single-use hashed token, 30-minute expiry, generic answer that cannot enumerate accounts, **all other sessions destroyed on reset** |
| Rate limits | Redis (Upstash REST) when `REDIS_URL` is set, per-process otherwise — `/api/health` says which |
| CSP | per-request nonce with `strict-dynamic`; `script-src` no longer allows inline |
| Tenant isolation | `workspace_id` from the session only; OAuth tokens sealed with AES-256-GCM and AAD-bound to the workspace and connector row |
| Authorization order | every route answers 401 before it answers 503: infrastructure state is never leaked to an anonymous caller |
| Error handling | `error.tsx`, `global-error.tsx`, `not-found.tsx`, and a clear "database not configured" screen instead of a login loop |
| SEO | `robots.txt` keeps `/app` out of search; `sitemap.xml` covers the public pages |
| Legal | `/privacy` and `/terms`, written to match what the code actually does |
| Sessions UI | "Sign out everywhere" in settings |
| Deploy | `railway.json`, `render.yaml`, `Dockerfile`, `docker-compose.yml` (Postgres + app, one command) |
| Audit | `npm run audit` — cryptographic checks always; HTTP checks when a server is available |

## What you must do before the first client

1. `openssl rand -base64 32` → `ENCRYPTION_KEY`. Store it in a password manager. Rotating it forces every OAuth connection to be re-made.
2. Point `APP_URL` at the real origin — OAuth redirect URIs and reset links are built from it.
3. Set `REDIS_URL` if you run more than one instance, or accept per-instance limits.
4. Set `RESEND_API_KEY` (or `MAIL_WEBHOOK_URL`) so password reset actually emails. Without it the link is returned in the API response for the operator, and the UI says so.
5. Configure database backups. LEads does not back up your database; your host does.
6. Register the OAuth apps you need (Google, Meta) and add the redirect URIs from `docs/connectors.md`.

## Deliberately not built

- **2FA / TOTP.** The schema has room (`users.disabled_at`), the UI does not. Add it before you sell to a company with compliance requirements.
- **Email verification on signup.** Friction without much benefit at this size; the invite flow is what actually gates access.
- **Multi-region or read replicas.** One Postgres, one app. Scale the database before you scale the app.
- **Audit log retention policy.** Rows accumulate. Add a nightly `delete from audit_log where created_at < now() - interval '1 year'` when it matters.
- **SMTP transport.** Resend or a webhook only; SMTP would need a dependency that is not tested here.

## Verify a deployment in five minutes

```bash
curl -s https://your-app/api/health | jq
#   ok: true, database: "postgres", encryption: "configured",
#   rateLimit: "redis", mail: "configured"

npm run audit https://your-app
#   FAILED=0 (all checks passed)
```

Then sign up, add three leads by hand, open `/app/pipeline`, move one forward, mark one lost and give a reason, and check `/app/reports` shows a win rate.
