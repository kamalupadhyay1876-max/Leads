import { Pool } from 'pg'

const url = process.env.DATABASE_URL

/** Safe diagnostics for PostgreSQL failures. Never log connection strings or credentials. */
export function databaseErrorSummary(error: unknown) {
  const value = error && typeof error === 'object' ? error as Record<string, unknown> : {}
  const rawMessage = typeof value.message === 'string' ? value.message : String(error)
  return {
    name: typeof value.name === 'string' ? value.name : 'Error',
    code: typeof value.code === 'string' ? value.code : undefined,
    errno: typeof value.errno === 'string' || typeof value.errno === 'number' ? value.errno : undefined,
    syscall: typeof value.syscall === 'string' ? value.syscall : undefined,
    hostname: typeof value.hostname === 'string' ? value.hostname : undefined,
    port: typeof value.port === 'number' || typeof value.port === 'string' ? value.port : undefined,
    message: rawMessage
      .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, 'postgres://[redacted]')
      .replace(/password\s*=\s*[^\s,;]+/gi, 'password=[redacted]')
      .slice(0, 300),
  }
}
const g = globalThis as unknown as { __leadsPool?: Pool; __leadsSchema?: Promise<void> }

export function pool(): Pool {
  if (!url) throw new Error('DATABASE_URL is not set. LEads has no in-memory mode: a lead product that forgets is not a lead product.')
  if (!g.__leadsPool) {
    g.__leadsPool = new Pool({
      connectionString: url,
      // a Unix-socket URL (host=/path) never uses TLS, and Railway/Heroku-style local links are
      // plain TCP. Only a remote host needs SSL.
      ssl: /localhost|127\.0\.0\.1|host=\/|host=%2F/.test(url) ? undefined : { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' },
      // 20–30 tenants share this. Ten connections, and every one of them is on a leash: a runaway
      // query is cancelled by the server, not left holding a slot until someone notices.
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 15_000,
      query_timeout: 15_000,
      options: '-c lock_timeout=5000 -c idle_in_transaction_session_timeout=20000',
      application_name: 'leads',
    })
    g.__leadsPool.on('error', (error) => {
      console.error('[db] idle pool client error', databaseErrorSummary(error))
    })
  }
  return g.__leadsPool
}

export const hasDb = () => Boolean(url)

/** Called once per process from ensureSchema; a bad config throws here, not on a user's request. */
let checked = false
function checkEnvOnce() {
  if (checked) return
  checked = true
  void import('./env').then(({ envProblems }) => {
    const problems = envProblems()
    if (problems.length > 0) console.error('[env] configuration problems:', problems.map((p) => `${p.key}: ${p.problem}`).join('; '))
  }).catch(() => undefined)
}

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchemaOnce()
  const result = await pool().query(sql, params)
  return result.rows as T[]
}

/** The schema is a precondition of every statement, not a favour the caller has to remember. */
let schemaOnce: Promise<void> | null = null
function ensureSchemaOnce(): Promise<void> {
  if (!hasDb() || process.env.SCHEMA_MANAGED_EXTERNALLY === 'true') return Promise.resolve()
  // the schema file itself must not recurse into this
  if (runningSchema) return Promise.resolve()
  if (!schemaOnce) schemaOnce = ensureSchema().catch((error) => { schemaOnce = null; throw error })
  return schemaOnce
}
let runningSchema = false

export async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params)
  return rows[0] ?? null
}

export async function tx<T>(fn: (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<T>): Promise<T> {
  await ensureSchemaOnce()
  const client = await pool().connect()
  try {
    await client.query('begin')
    const result = await fn({ query: async (sql, params = []) => ({ rows: (await client.query(sql, params)).rows }) })
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    client.release()
  }
}

/** Applied once per process; every statement is idempotent. */
export async function ensureSchema() {
  checkEnvOnce()
  if (!hasDb() || process.env.SCHEMA_MANAGED_EXTERNALLY === 'true') return
  runningSchema = true
  if (!g.__leadsSchema) {
    const fs = await import('node:fs/promises')
    const path = await import('node:path')
    const sql = await fs.readFile(path.join(process.cwd(), 'db', 'schema.sql'), 'utf8')
    g.__leadsSchema = pool().query(sql).then(() => undefined).catch((error) => {
      console.error('[db] schema failed', error)
      g.__leadsSchema = undefined
      throw error
    })
  }
  try {
    await g.__leadsSchema
  } finally {
    runningSchema = false
  }
}
