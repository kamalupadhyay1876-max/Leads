/**
 * Rate limiting that works on more than one instance.
 *
 * With REDIS_URL set it uses a Redis INCR + EXPIRE via the REST API (Upstash compatible), which is
 * the correct answer when you run more than one process. Without it, an in-process counter is used
 * and /api/health says so — a limit that only exists inside one lambda is not a limit.
 */
type Result = { ok: boolean; remaining: number; retryAfter?: number }

const memory = new Map<string, { count: number; reset: number }>()

import { getAppSecret } from '@/lib/app-secrets'

async function redisConfig(): Promise<{ url: string; token: string } | { invalid: true } | null> {
  const url = await getAppSecret('REDIS_URL') ?? process.env.REDIS_URL ?? ''
  if (!url) return null
  const token = await getAppSecret('REDIS_TOKEN') ?? process.env.REDIS_TOKEN ?? ''
  if (!token) return { invalid: true }
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.upstash.io')) return { invalid: true }
    return { url: url.replace(/\\/$/, ''), token }
  } catch { return { invalid: true } }
}

export const limiterMode = () => (process.env.REDIS_URL ? 'redis' : 'memory')

async function redis(command: string[], config: { url: string; token: string }): Promise<number | null> {
  try {
    const response = await fetch(`${config.url}/${command.map(encodeURIComponent).join('/')}`, {
      headers: { Authorization: `Bearer ${config.token}` },
      cache: 'no-store',
    })
    if (!response.ok) return null
    const data = (await response.json()) as { result?: number }
    return typeof data.result === 'number' ? data.result : null
  } catch {
    return null
  }
}

export async function limit(key: string, max: number, windowMs: number): Promise<Result> {
  const seconds = Math.ceil(windowMs / 1000)
  const bucket = `rl:${key}`

  const config = await redisConfig()
  if (config && 'invalid' in config) return { ok: false, remaining: 0, retryAfter: seconds }
  const count = config ? await redis(['incr', bucket], config) : null
  if (config && count === null) return { ok: false, remaining: 0, retryAfter: seconds }
  if (count !== null && config) {
    if (count === 1) await redis(['expire', bucket, String(seconds)], config)
    const ttl = await redis(['ttl', bucket], config)
    return { ok: count <= max, remaining: Math.max(0, max - count), retryAfter: ttl && ttl > 0 ? ttl : seconds }
  }

  const now = Date.now()
  const current = memory.get(key)
  if (!current || current.reset < now) {
    memory.set(key, { count: 1, reset: now + windowMs })
    return { ok: true, remaining: max - 1 }
  }
  if (current.count >= max) return { ok: false, remaining: 0, retryAfter: Math.ceil((current.reset - now) / 1000) }
  current.count += 1
  return { ok: true, remaining: max - current.count }
}
