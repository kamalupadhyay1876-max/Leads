/**
 * Rate limiting that works on more than one instance.
 *
 * With REDIS_URL + REDIS_TOKEN set it uses Upstash Redis. Redis errors fail closed:
 * silently falling back to per-process memory would weaken an advertised global limit.
 * The memory fallback is bounded and periodically sweeps expired entries.
 */
type Result = { ok: boolean; remaining: number; retryAfter?: number }

const memory = new Map<string, { count: number; reset: number }>()
let memoryOperations = 0
const MEMORY_MAX_KEYS = 20_000

import { getAppSecret } from '@/lib/app-secrets'

async function redisConfig(): Promise<{ url: string; token: string } | { invalid: true } | null> {
  const url = await getAppSecret('REDIS_URL') ?? process.env.REDIS_URL ?? ''
  if (!url) return null
  const token = await getAppSecret('REDIS_TOKEN') ?? process.env.REDIS_TOKEN ?? ''
  if (!token) return { invalid: true }
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.upstash.io')) return { invalid: true }
    return { url: url.replace(/\/$/, ''), token }
  } catch { return { invalid: true } }
}

export const limiterMode = () => (process.env.REDIS_URL ? 'redis' : 'memory (per process)')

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

function memoryLimit(key: string, max: number, windowMs: number): Result {
  const now = Date.now()
  memoryOperations += 1

  // Keep attacker-controlled, high-cardinality keys from growing this map forever.
  if (memoryOperations % 128 === 0 || memory.size >= MEMORY_MAX_KEYS) {
    for (const [entryKey, entry] of memory) {
      if (entry.reset <= now) memory.delete(entryKey)
    }
  }

  const current = memory.get(key)
  if (!current || current.reset <= now) {
    if (memory.size >= MEMORY_MAX_KEYS) {
      return { ok: false, remaining: 0, retryAfter: 30 }
    }
    memory.set(key, { count: 1, reset: now + windowMs })
    return { ok: true, remaining: Math.max(0, max - 1) }
  }
  if (current.count >= max) {
    return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((current.reset - now) / 1000)) }
  }
  current.count += 1
  return { ok: true, remaining: Math.max(0, max - current.count) }
}

export async function limit(key: string, max: number, windowMs: number): Promise<Result> {
  const seconds = Math.max(1, Math.ceil(windowMs / 1000))
  const bucket = `rl:${key}`

  const config = await redisConfig()
  if (config && 'invalid' in config) return { ok: false, remaining: 0, retryAfter: seconds }

  if (config) {
    const count = await redis(['incr', bucket], config)
    if (count === null) return { ok: false, remaining: 0, retryAfter: seconds }

    if (count === 1) {
      const expirySet = await redis(['expire', bucket, String(seconds)], config)
      if (expirySet !== 1) {
        // Never leave a counter without a TTL: it could permanently lock out the client.
        await redis(['del', bucket], config)
        return { ok: false, remaining: 0, retryAfter: seconds }
      }
    }

    const ttl = await redis(['ttl', bucket], config)
    if (ttl === null || ttl === -1) {
      // Missing TTL is unsafe. Delete best-effort and fail closed for this request.
      await redis(['del', bucket], config)
      return { ok: false, remaining: 0, retryAfter: seconds }
    }
    if (ttl === -2) {
      // The bucket expired between INCR and TTL; the next request starts a fresh window.
      return { ok: true, remaining: Math.max(0, max - 1) }
    }
    return {
      ok: count <= max,
      remaining: Math.max(0, max - count),
      retryAfter: Math.max(1, ttl),
    }
  }

  return memoryLimit(key, max, windowMs)
}
