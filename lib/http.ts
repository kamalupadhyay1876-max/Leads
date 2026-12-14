import { z } from 'zod'

export const json = (data: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(data), { ...init, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(init?.headers ?? {}) } })

export const fail = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  json({ error: { code, message, ...(fields ? { fields } : {}) } }, { status })

/** Convert unexpected API exceptions into stable JSON errors without leaking SQL or secrets. */
export function safe<T extends (...args: any[]) => Promise<Response>>(handler: T) {
  return async (...args: Parameters<T>): Promise<Response> => {
    const requestId = crypto.randomUUID()
    try {
      return await handler(...args)
    } catch (error) {
      const value = error && typeof error === 'object' ? error as Record<string, unknown> : {}
      console.error('[api] unhandled route error', {
        requestId,
        name: typeof value.name === 'string' ? value.name : 'Error',
        code: typeof value.code === 'string' ? value.code : undefined,
      })
      return fail(500, 'internal_error', `Request failed. Reference: ${requestId}`)
    }
  }
}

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

/** Read a JSON object with a strict streaming byte cap before parsing it. */
export async function readJsonObject(
  req: Request,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; response: Response }> {
  const declaredLength = req.headers.get('content-length')
  if (declaredLength !== null) {
    const length = Number(declaredLength)
    if (!Number.isSafeInteger(length) || length < 0) {
      return { ok: false, response: fail(400, 'bad_content_length', 'Invalid request body length.') }
    }
    if (length > maxBytes) return { ok: false, response: fail(413, 'payload_too_large', 'Request body is too large.') }
  }

  const reader = req.body?.getReader()
  if (!reader) return { ok: false, response: fail(400, 'bad_json', 'Send a JSON object.') }
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return { ok: false, response: fail(413, 'payload_too_large', 'Request body is too large.') }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, response: fail(400, 'bad_json', 'Send a JSON object.') }
    }
    return { ok: true, data: value as Record<string, unknown> }
  } catch {
    return { ok: false, response: fail(400, 'bad_json', 'Send a valid JSON object.') }
  } finally {
    try { reader.releaseLock() } catch { /* stream already released */ }
  }
}

/** Bounded form-data parser for the public connector intake. */
export async function readFormData(req: Request, maxBytes = MAX_JSON_BODY_BYTES) {
  const declaredLength = req.headers.get('content-length')
  if (declaredLength !== null) {
    const length = Number(declaredLength)
    if (!Number.isSafeInteger(length) || length < 0) {
      return { ok: false as const, response: fail(400, 'bad_content_length', 'Invalid request body length.') }
    }
    if (length > maxBytes) return { ok: false as const, response: fail(413, 'payload_too_large', 'Request body is too large.') }
  }
  const reader = req.body?.getReader()
  if (!reader) return { ok: false as const, response: fail(400, 'bad_body', 'Send form data.') }
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return { ok: false as const, response: fail(413, 'payload_too_large', 'Request body is too large.') }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    const response = new Response(bytes, { headers: { 'Content-Type': req.headers.get('content-type') ?? '' } })
    return { ok: true as const, data: await response.formData() }
  } catch {
    return { ok: false as const, response: fail(400, 'bad_body', 'Send valid form data.') }
  } finally {
    try { reader.releaseLock() } catch { /* stream already released */ }
  }
}

/** Bounded text parser for connector payloads that are not JSON or form-data. */
export async function readTextBody(req: Request, maxBytes = MAX_JSON_BODY_BYTES) {
  const declaredLength = req.headers.get('content-length')
  if (declaredLength !== null) {
    const length = Number(declaredLength)
    if (!Number.isSafeInteger(length) || length < 0) {
      return { ok: false as const, response: fail(400, 'bad_content_length', 'Invalid request body length.') }
    }
    if (length > maxBytes) return { ok: false as const, response: fail(413, 'payload_too_large', 'Request body is too large.') }
  }
  const reader = req.body?.getReader()
  if (!reader) return { ok: true as const, data: '' }
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined)
        return { ok: false as const, response: fail(413, 'payload_too_large', 'Request body is too large.') }
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    return { ok: true as const, data: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  } catch {
    return { ok: false as const, response: fail(400, 'bad_body', 'Send a valid text body.') }
  } finally {
    try { reader.releaseLock() } catch { /* stream already released */ }
  }
}

/* ── rate limits: per process, deliberately simple ─────────────────────── */

const buckets = new Map<string, { count: number; reset: number }>()
let bucketOperations = 0

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now()
  if (++bucketOperations % 128 === 0 || buckets.size > 10_000) {
    for (const [storedKey, value] of buckets) if (value.reset <= now) buckets.delete(storedKey)
  }
  if (buckets.size >= 50_000 && !buckets.has(key)) return { ok: false, remaining: 0, retryAfter: Math.ceil(windowMs / 1000) }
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
  try {
    const parsedOrigin = new URL(origin)
    const allowedOrigins = new Set<string>()
    const appUrl = process.env.APP_URL
    if (appUrl) {
      try { allowedOrigins.add(new URL(appUrl).origin) } catch { /* invalid APP_URL is rejected by env validation */ }
    }
    try { allowedOrigins.add(new URL(req.url).origin) } catch { /* malformed request URL */ }
    const host = req.headers.get('host')
    const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
    if (host && forwardedProto && /^[a-z][a-z0-9+.-]*$/.test(forwardedProto)) {
      allowedOrigins.add(`${forwardedProto}://${host.toLowerCase()}`)
    }
    return allowedOrigins.has(parsedOrigin.origin)
  } catch {
    return false
  }
}

export const guard = (req: Request) => (originOk(req) ? null : fail(403, 'bad_origin', 'Cross-origin write refused.'))


/** Every route that needs the database says so plainly instead of throwing. */
export const notConfigured = () => fail(503, 'not_configured', 'DATABASE_URL is not set on this server. LEads has no in-memory mode.')
