# Deploy to Railway — one service, nothing external

The image carries Postgres, the schema and the app. You upload the repo, Railway builds it, and it
runs. No Neon, no Supabase, no Redis, no mail provider, no environment variables you must invent.

## Steps

1. **Push this folder to a GitHub repo** (private is fine).
2. **railway.app → New Project → Deploy from GitHub** → pick the repo.
   Railway reads `railway.json`, builds the `Dockerfile`, and runs `./docker-entrypoint.sh`.
3. **Add a volume** — the only manual step, and it matters:
   service → **Variables/Settings → Volumes → New Volume → mount path `/data`**.
   Without it, the database lives in the container's writable layer and is **lost on every redeploy**.
4. Wait for the build. First boot takes 60–90 seconds: it initialises Postgres, creates the `leads`
   database, applies `db/schema.sql`, then starts the app.
5. Open **`/api/health`**. It must say:
   ```json
   { "ok": true, "database": "postgres", "encryption": "configured",
     "storage": "bundled Postgres (data in /data)" }
   ```
6. Open `/signup`, create a workspace, add three leads by hand, then `/app/pipeline`.

## What happens on boot

```
docker-entrypoint.sh
 ├─ ENCRYPTION_KEY?      not set → generate 32 bytes, save to /data/encryption.key, chmod 600
 ├─ /data/pg empty?      → initdb, trust auth, listen on 127.0.0.1 only
 ├─ start Postgres       → wait until it accepts connections
 ├─ create db "leads"    → if missing
 ├─ APP_URL              → derived from RAILWAY_PUBLIC_DOMAIN if unset
 ├─ scripts/migrate.mjs  → applies db/schema.sql, retries 20× (idempotent)
 └─ next start -H 0.0.0.0 -p $PORT
```

Nothing listens on Postgres from outside the container: it binds `127.0.0.1`, so the database is not
reachable from the internet even though it shares the container.

## Environment variables

**None are required.** These are optional overrides:

| Key | Default | Why you'd set it |
| --- | --- | --- |
| `ENCRYPTION_KEY` | generated into `/data/encryption.key` | to keep the key under your own control instead of on the volume |
| `APP_URL` | `https://$RAILWAY_PUBLIC_DOMAIN` | if you put a custom domain in front |
| `DATABASE_URL` | `postgresql://postgres@127.0.0.1:5432/leads` | to point at an external Postgres instead |
| `RESEND_API_KEY` / `MAIL_WEBHOOK_URL` | unset | so password-reset emails actually send |
| `GOOGLE_CLIENT_ID` / `META_APP_ID` … | unset | to enable the OAuth connectors |

## The trade-off, stated plainly

One container running the app and its database is the right shape for **one business, one deploy**,
which is what this is sold as. It is not right for horizontal scaling:

- **One replica only.** Two replicas would each start their own Postgres on the same volume and
  corrupt it. `railway.json` pins `numReplicas: 1`.
- **Backups are yours.** Take volume snapshots, or run `pg_dump` on a schedule. There is no managed
  point-in-time recovery.
- **Upgrades need a restart window.** Postgres restarts with the container.

If a client outgrows that, move the database to a managed instance and set `DATABASE_URL` — the code
already prefers it over the bundled one, and `storage` in `/api/health` will say so.

## Restore and inspect

```bash
# shell into the running service
railway run sh
su-exec postgres psql -U postgres -d leads -c '\dt'
```

## If the build fails

- **`apk add postgresql` fails** → the base image moved; pin `node:20-alpine` in the Dockerfile.
- **Health stays red** → open the deploy logs. `[migrate] attempt n/20 failed` means Postgres did not
  come up; usually the volume is not mounted at `/data`, so initdb had nowhere to write.
- **`ok:false, database:"not configured"`** → the entrypoint did not run. Check that the service's
  start command is `./docker-entrypoint.sh` and not `npm run start`.
