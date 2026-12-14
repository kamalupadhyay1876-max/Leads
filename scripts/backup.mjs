/**
 * A backup you have never restored is not a backup. This writes a dated dump and then proves it
 * opens, because a corrupt dump discovered on the day you need it is worse than none.
 *
 *   node scripts/backup.mjs [outputDir]
 *
 * Run it daily from a cron (Railway: a scheduled job). Keep the last 7.
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import path from 'node:path'

const run = promisify(execFile)
// pg_dump must be the same major version as the server, or it refuses. Allow an explicit binary so
// a host with several versions installed is not a dead end.
const PG_DUMP = process.env.PG_DUMP_BIN ?? 'pg_dump'
const PG_RESTORE = process.env.PG_RESTORE_BIN ?? 'pg_restore'
const url = process.env.DATABASE_URL
if (!url) { console.error('DATABASE_URL is not set'); process.exit(1) }

const dir = process.argv[2] ?? process.env.BACKUP_DIR ?? '/data/backups'
await fs.mkdir(dir, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const file = path.join(dir, `leads-${stamp}.dump`)

try {
  await run(PG_DUMP, ['--format=custom', '--no-owner', '--no-privileges', `--file=${file}`, url], { maxBuffer: 64 * 1024 * 1024 })
  const size = (await fs.stat(file)).size
  // the restore check: pg_restore --list fails on a corrupt archive
  const { stdout } = await run(PG_RESTORE, ['--list', file], { maxBuffer: 64 * 1024 * 1024 })
  const tables = stdout.split('\n').filter((line) => line.includes('TABLE DATA')).length
  console.log(`backup ok: ${file} (${(size / 1024).toFixed(0)} KB, ${tables} tables verified)`)

  // keep the last seven
  const files = (await fs.readdir(dir)).filter((name) => name.endsWith('.dump')).sort()
  for (const old of files.slice(0, Math.max(0, files.length - 7))) await fs.unlink(path.join(dir, old))
} catch (problem) {
  const message = problem instanceof Error ? problem.message : String(problem)
  console.error('backup failed:', message)
  if (/server version|version mismatch/i.test(message)) {
    console.error('pg_dump must match the server major version. Set PG_DUMP_BIN and PG_RESTORE_BIN to binaries of the same version.')
  }
  process.exit(1)
}
