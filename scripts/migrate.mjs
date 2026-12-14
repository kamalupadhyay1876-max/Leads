/**
 * Applies db/schema.sql. Every statement is idempotent, so running it on every boot is safe
 * and is what makes a one-click deploy work without a separate migration step.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import pg from 'pg'

if (process.env.SCHEMA_MANAGED_EXTERNALLY === 'true') {
  console.log('[migrate] schema is managed externally; skipping runtime DDL')
  process.exit(0)
}

const url = process.env.DATABASE_URL
if (!url) {
  console.error('[migrate] DATABASE_URL is not set')
  process.exit(1)
}

const attempts = Number(process.env.MIGRATE_ATTEMPTS ?? 20)
const sql = await fs.readFile(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8')

for (let attempt = 1; attempt <= attempts; attempt += 1) {
  const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } })
  try {
    await client.connect()
    await client.query(sql)
    const tables = await client.query("select count(*)::int as n from information_schema.tables where table_schema = 'public'")
    console.log(`[migrate] schema applied — ${tables.rows[0].n} tables`)
    await client.end()
    process.exit(0)
  } catch (error) {
    await client.end().catch(() => undefined)
    const wait = Math.min(2000, 250 * attempt)
    console.error(`[migrate] attempt ${attempt}/${attempts} failed: ${String(error).slice(0, 160)}`)
    if (attempt === attempts) process.exit(1)
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
}
