#!/bin/sh
# One container: Postgres, schema, then the app. Nothing external required.
set -e

DATA="${DATA_DIR:-/data}"
PGDATA="$DATA/pg"
mkdir -p "$DATA"

# ── encryption key ──────────────────────────────────────────────────────────
if [ -z "$ENCRYPTION_KEY" ]; then
  if [ -f "$DATA/encryption.key" ]; then
    ENCRYPTION_KEY="$(cat "$DATA/encryption.key")"
  else
    ENCRYPTION_KEY="$(head -c 32 /dev/urandom | base64)"
    printf '%s' "$ENCRYPTION_KEY" > "$DATA/encryption.key"
    chmod 600 "$DATA/encryption.key"
    echo "[leads] generated ENCRYPTION_KEY and saved it to $DATA/encryption.key"
    if [ ! -w "$DATA" ]; then
      echo "[leads] WARNING: $DATA is not writable, so this key will change on every deploy and"
      echo "[leads] every credential saved in the app will become unreadable. Set ENCRYPTION_KEY as a variable."
    fi
    echo "[leads] set ENCRYPTION_KEY yourself if you want it under your own control"
  fi
  export ENCRYPTION_KEY
fi

# ── postgres ────────────────────────────────────────────────────────────────
# If DATABASE_URL points somewhere else (Supabase, Railway's own Postgres, Neon), the bundled
# database is not started at all: it would only waste ~50 MB and slow every boot.
EXTERNAL_DB=""
case "${DATABASE_URL:-}" in
  ""|*127.0.0.1*|*localhost*) EXTERNAL_DB="" ;;
  *) EXTERNAL_DB="1" ;;
esac

if [ -z "$EXTERNAL_DB" ]; then
  if [ ! -s "$PGDATA/PG_VERSION" ]; then
    echo "[leads] initialising Postgres in $PGDATA"
    mkdir -p "$PGDATA"
    chown -R postgres:postgres "$DATA"
    su-exec postgres initdb -D "$PGDATA" -A trust -U postgres >/dev/null
  fi
  chown -R postgres:postgres "$DATA"

  echo "[leads] starting Postgres"
  su-exec postgres pg_ctl -D "$PGDATA" -o "-c listen_addresses=127.0.0.1 -p 5432 -c fsync=off -c synchronous_commit=off" -w -t 60 start

  su-exec postgres psql -U postgres -tAc "select 1 from pg_database where datname='leads'" | grep -q 1 \
    || su-exec postgres createdb -U postgres leads
else
  echo "[leads] external database configured — bundled Postgres not started"
fi

export DATABASE_URL="${DATABASE_URL:-postgresql://postgres@127.0.0.1:5432/leads}"

# Railway gives the public domain; use it so OAuth redirects and reset links are correct
if [ -z "$APP_URL" ] && [ -n "$RAILWAY_PUBLIC_DOMAIN" ]; then
  export APP_URL="https://$RAILWAY_PUBLIC_DOMAIN"
fi

# ── schema ──────────────────────────────────────────────────────────────────
echo "[leads] applying schema"
node scripts/migrate.mjs

# ── app ─────────────────────────────────────────────────────────────────────
echo "[leads] starting the app on port ${PORT:-3000}"
exec node_modules/.bin/next start -H 0.0.0.0 -p "${PORT:-3000}"
