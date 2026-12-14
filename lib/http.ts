import { z } from 'zod'

export const json = (data: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(data), { ...init, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(init?.headers ?? {}) } })

export const fail = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  json({ error: { code, message, ...(fields ? { fields } : {}) } }, { status })

const MAX_JSON_BODY_BYTES = 256 * 1024

export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: Response }> {
  const declaredLength = req.headers.get('content-length')
  if (declaredLength !== null) {
    const length = Number(declaredLength)
    if (!Number.isSafeInteger(length) || length < 0) {
      return { ok: false, response: fail(400, 'bad_content_length', 'Invalid request body length.') }
    }
    if (length > MAX_JSON_BODY_BYTES) {
      return { ok: false, response: fail(413, 'payload_too_large', 'Request body exceeds 256 KB.') }
    }
  }

  const reader = req.body?.getReader()
  if (!reader) return { ok: false, response: fail(400, 'bad_json', 'Send a JSON body.') }
  const chunks: Uint8Array[] = []
  let total = 0
  let raw: unknown
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > MAX_JSON_BODY_BYTES) {
        await reader.cancel().catch(() => undefined)
        return { ok: false, response: fail(413, 'payload_too_large', 'Request body exceeds 256 KB.') }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.byteLength
    }
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return { ok: false, response: fail(400, 'bad_json', 'Send a JSON body.') }
  } finally {
    try { reader.releaseLock() } catch { /* already released by the stream */ }
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) fields[issue.path.join('.') || '_'] = issue.message
    return { ok: false, response: fail(422, 'validation_failed', 'Check the highlighted fields.', fields) }
  }
  return { ok: true, data: parsed.data }
}

/* ── rate limits: per process, deliberately simple ─────────────────────── */

const buckets = new Map<string, { count: number; reset: number }>()

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || bucket.reset < now) {
    buckets.set(key, { count: 1, reset: now + windowMs })
    return { ok: true, remaining: limit - 1 }
  }
  if (bucket.count >= limit) return { ok: false, remaining: 0, retryAfter: Math.ceil((bucket.reset - now) / 1000) }
  bucket.count += 1
  return { ok: true, remaining: limit - bucket.count }
}

export const clientIp = (req: Request) => {
  // Railway's public HTTP edge overwrites X-Real-IP with the visitor IP. It does not promise a
  // fixed X-Forwarded-For hop count. Keep the trust boundary explicit: no XFF fallback.
  return req.headers.get('x-real-ip')?.trim() || 'unknown'
}

/**
 * CSRF: browsers send Origin on cross-site writes. We accept a missing Origin (curl, webhooks)
 * but reject a mismatched one. SameSite=Lax on the cookie is the second layer.
 */
export function originOk(req: Request): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return true
  const host = req.headers.get('host')
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export const guard = (req: Request) => (originOk(req) ? null : fail(403, 'bad_origin', 'Cross-origin write refused.'))


/** Every route that needs the database says so plainly instead of throwing. */
export const notConfigured = () => fail(503, 'not_configured', 'DATABASE_URL is not set on this server. LEads has no in-memory mode.')
