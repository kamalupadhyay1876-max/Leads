/**
 * Create a private PostgreSQL public-schema archive and verify that pg_restore can read it.
 * The output directory must be persistent and private. For off-site backups, use
 * .github/workflows/backup.yml (private Cloudflare R2; no GitHub artifacts).
 *
 *   node scripts/backup.mjs [outputDir]
 *
 * Keeps the last seven local archives. This validates archive readability, not a full restore.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'

const run = promisify(execFile)
const PG_DUMP = process.env.PG_DUMP_BIN ?? 'pg_dump'
const PG_RESTORE = process.env.PG_RESTORE_BIN ?? 'pg_restore'
const url = process.env.DATABASE_URL_LEAST_PRIVILEGE || process.env.DATABASE_URL
if (!url) { console.error('A database connection URL is not set'); process.exit(1) }

let connection
try {
  connection = new URL(url)
  if (!['postgres:', 'postgresql:'].includes(connection.protocol)) throw new Error('invalid protocol')
} catch {
  console.error('Database connection URL is invalid')
  process.exit(1)
}

process.umask(0o077)
const dir = process.argv[2] ?? process.env.BACKUP_DIR ?? '/data/backups'
await fs.mkdir(dir, { recursive: true, mode: 0o700 })
await fs.chmod(dir, 0o700)

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const file = path.join(dir, `leads-${stamp}.dump`)
const caFile = path.join(dir, '.supabase-root.crt')
const caBase64 = process.env.DATABASE_CA_CERT_BASE64
const sslRejectUnauthorized = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false'

const env = {
  ...process.env,
  PGHOST: connection.hostname,
  PGPORT: connection.port || '5432',
  PGDATABASE: decodeURIComponent(connection.pathname.replace(/^\//, '')),
  PGUSER: decodeURIComponent(connection.username),
  PGPASSWORD: decodeURIComponent(connection.password),
  PGSSLMODE: sslRejectUnauthorized ? 'verify-full' : 'require',
}
if (sslRejectUnauthorized) {
  if (!caBase64) {
    console.error('DATABASE_CA_CERT_BASE64 is required for certificate-verified backups')
    process.exit(1)
  }
  const ca = Buffer.from(caBase64, 'base64')
  if (!ca.length) {
    console.error('DATABASE_CA_CERT_BASE64 is invalid')
    process.exit(1)
  }
  await fs.writeFile(caFile, ca, { mode: 0o600 })
  env.PGSSLROOTCERT = caFile
}

try {
  await run(PG_DUMP, ['--schema=public', '--format=custom', '--no-owner', '--no-privileges', `--file=${file}`], {
    env,
    maxBuffer: 64 * 1024 * 1024,
  })
  await fs.chmod(file, 0o600)
  const size = (await fs.stat(file)).size
  const { stdout } = await run(PG_RESTORE, ['--list', file], { env, maxBuffer: 64 * 1024 * 1024 })
  const tableDataEntries = stdout.split('\n').filter((line) => line.includes('TABLE DATA')).length
  console.log(`backup archive verified: ${path.basename(file)} (${(size / 1024).toFixed(0)} KB, ${tableDataEntries} table-data entries)`)

  const files = (await fs.readdir(dir)).filter((name) => /^leads-.*\.dump$/.test(name)).sort()
  for (const old of files.slice(0, Math.max(0, files.length - 7))) await fs.unlink(path.join(dir, old))
} catch (problem) {
  await fs.unlink(file).catch(() => undefined)
  const message = problem instanceof Error ? problem.message : String(problem)
  console.error('backup failed:', message.slice(0, 300))
  if (/server version|version mismatch/i.test(message)) {
    console.error('pg_dump must match the server major version. Set PG_DUMP_BIN and PG_RESTORE_BIN to PostgreSQL 17 binaries.')
  }
  process.exit(1)
} finally {
  await fs.unlink(caFile).catch(() => undefined)
}
