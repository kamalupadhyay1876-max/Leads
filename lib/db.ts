import { Pool } from 'pg'

const url = process.env.DATABASE_URL
const g = globalThis as unknown as { __leadsPool?: Pool; __leadsSchema?: Promise<void> }

export function pool(): Pool {
  if (!url) throw new Error('DATABASE_URL is not set. LEads has no in-memory mode: a lead product that forgets is not a lead product.')
  if (!g.__leadsPool) {
    g.__leadsPool = new Pool({
      connectionString: url,
      ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' },
      max: 5,
      idleTimeoutMillis: 20_000,
    })
  }
  return g.__leadsPool
}

export const hasDb = () => Boolean(url)

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema()
  const result = await pool().query(sql, params)
  return result.rows as T[]
}

export async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params)
  return rows[0] ?? null
}

export async function tx<T>(fn: (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<T>): Promise<T> {
  await ensureSchema()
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
  if (!hasDb()) return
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
  await g.__leadsSchema
}
