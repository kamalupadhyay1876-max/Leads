/**
 * Shared rate limiting with an explicit single-process fallback.
 *
 * When REDIS_URL is configured, one Lua script increments and assigns TTL atomically. A Redis
 * outage fails closed instead of silently weakening auth throttles. Without Redis, the bounded
 * in-process map is suitable only for a single replica and resets on process restart.
 */
import { createHash } from 'node:crypto'

type Result = { ok: boolean; remaining: number; retryAfter?: number }
type RedisResult = { count: number; ttl: number }

const memory = new Map<string, { count: number; reset: number }>()
const redisUrl = process.env.REDIS_URL
const redisToken = process.env.REDIS_TOKEN
let memoryOperations = 0

const redisScript = [
  "local count = redis.call('INCR', KEYS[1])",
  "local ttl = redis.call('TTL', KEYS[1])",
  "if count == 1 or ttl < 0 then",
  "  redis.call('EXPIRE', KEYS[1], ARGV[1])",
  "  ttl = redis.call('TTL', KEYS[1])",
  "end",
  "return {count, ttl}",
].join('\n')

const keyHash = (key: string) => createHash('sha256').update(key).digest('hex')

export const limiterMode = () => (redisUrl ? 'redis' : 'memory')

async function redisLimit(bucket: string, seconds: number): Promise<RedisResult | null> {
  if (!redisUrl) return null
  try {
    const response = await fetch(redisUrl.replace(/\\/+$/, ''), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(redisToken ? { Authorization: `Bearer ${redisToken}` } : {}),
      },
      body: JSON.stringify(['EVAL', redisScript, 1, bucket, seconds]),
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    })
    if (!response.ok) return null
    const data = (await response.json()) as { result?: unknown }
    if (!Array.isArray(data.result) || data.result.length < 2) return null
    const count = Number(data.result[0])
    const ttl = Number(data.result[1])
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isFinite(ttl)) return null
    return { count, ttl }
  } catch {
    return null
  }
}

export async function limit(key: string, max: number, windowMs: number): Promise<Result> {
  const seconds = Math.max(1, Math.ceil(windowMs / 1000))
  const bucket = `rl:${keyHash(key)}`

  if (redisUrl) {
    const result = await redisLimit(bucket, seconds)
    // Do not downgrade to per-process memory if a configured shared limiter is unavailable.
    if (!result) return { ok: false, remaining: 0, retryAfter: seconds }
    return {
      ok: result.count <= max,
      remaining: Math.max(0, max - result.count),
      retryAfter: result.ttl > 0 ? result.ttl : seconds,
    }
  }

  const now = Date.now()
  if (++memoryOperations % 128 === 0 || memory.size > 10_000) {
    for (const [storedKey, value] of memory) {
      if (value.reset <= now) memory.delete(storedKey)
    }
  }
  if (memory.size >= 50_000 && !memory.has(bucket)) {
    return { ok: false, remaining: 0, retryAfter: seconds }
  }

  const current = memory.get(bucket)
  if (!current || current.reset <= now) {
    memory.set(bucket, { count: 1, reset: now + windowMs })
    return { ok: true, remaining: Math.max(0, max - 1) }
  }
  if (current.count >= max) {
    return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((current.reset - now) / 1000)) }
  }
  current.count += 1
  return { ok: true, remaining: Math.max(0, max - current.count) }
}
