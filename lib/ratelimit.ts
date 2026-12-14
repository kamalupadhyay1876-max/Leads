/**
 * Rate limiting that works on more than one instance.
 *
 * With REDIS_URL set it uses a Redis INCR + EXPIRE via the REST API (Upstash compatible), which is
 * the correct answer when you run more than one process. Without it, an in-process counter is used
 * and /api/health says so — a limit that only exists inside one lambda is not a limit.
 */
type Result = { ok: boolean; remaining: number; retryAfter?: number }

const memory = new Map<string, { count: number; reset: number }>()

const redisUrl = process.env.REDIS_URL
const redisToken = process.env.REDIS_TOKEN

export const limiterMode = () => (redisUrl ? 'redis' : 'memory')

async function redis(command: string[]): Promise<number | null> {
  if (!redisUrl) return null
  try {
    const response = await fetch(`${redisUrl}/${command.map(encodeURIComponent).join('/')}`, {
      headers: redisToken ? { Authorization: `Bearer ${redisToken}` } : undefined,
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

  const count = await redis(['incr', bucket])
  if (count !== null) {
    if (count === 1) await redis(['expire', bucket, String(seconds)])
    const ttl = await redis(['ttl', bucket])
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
