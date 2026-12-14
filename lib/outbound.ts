import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { request as httpsRequest } from 'node:https'

type LookupAddress = { address: string; family: number }
type PostResult = { ok: boolean; status: number }

const blockedSuffixes = ['.localhost', '.local', '.internal', '.lan', '.home', '.test', '.invalid', '.onion']

export function isPublicIp(address: string): boolean {
  const family = isIP(address)
  if (family === 4) {
    const p = address.split('.').map(Number)
    if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
    const [a, b, c] = p
    if (a === 0 || a === 10 || a === 127 || a >= 224 || a === 255) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && b === 168) return false
    if (a === 192 && b === 0) return false
    if (a === 192 && b === 88 && c === 99) return false
    if (a === 198 && (b === 18 || b === 19)) return false
    if (a === 198 && b === 51 && c === 100) return false
    if (a === 203 && b === 0 && c === 113) return false
    return true
  }
  if (family === 6) {
    const value = address.toLowerCase().split('%')[0]
    if (value === '::' || value === '::1' || value.startsWith('::ffff:')) return false
    if (value.startsWith('fc') || value.startsWith('fd') || /^fe[89ab]/.test(value) || value.startsWith('ff')) return false
    if (value.startsWith('2002:')) return false // deprecated 6to4 embeds an IPv4 destination
    if (value.startsWith('2001:') && Number.parseInt(value.split(':')[1] || '0', 16) === 0x0db8) return false // IPv6 documentation range
    if (value.startsWith('3fff:')) return false // IPv6 documentation range
    if (value.startsWith('2001:') && Number.parseInt(value.split(':')[1] || '0', 16) <= 0x01ff) return false // IETF protocol assignments (2001::/23)
    const first = Number.parseInt(value.split(':')[0] || '0', 16)
    return Number.isFinite(first) && first >= 0x2000 && first <= 0x3fff
  }
  return false
}

export function validatePublicHttpsUrl(rawUrl: string, allowedHosts?: readonly string[]): URL {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new Error('Webhook URL is invalid.')
  }
  if (url.protocol !== 'https:' || (url.port && url.port !== '443')) {
    throw new Error('Webhook URL must use HTTPS on port 443.')
  }
  if (url.username || url.password) throw new Error('Webhook URL must not contain embedded credentials.')
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!host.includes('.') || blockedSuffixes.some((suffix) => host.endsWith(suffix)) || isIP(host) !== 0) {
    throw new Error('Webhook URL must use a public DNS hostname.')
  }
  if (allowedHosts && !allowedHosts.map((item) => item.toLowerCase()).includes(host)) {
    throw new Error('Webhook host is not on the provider allowlist.')
  }
  return url
}

async function resolvePublicAddresses(hostname: string, timeoutMs: number): Promise<LookupAddress[]> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const records = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Webhook DNS lookup timed out.')), timeoutMs)
      }),
    ])
    const addresses = records as LookupAddress[]
    if (!addresses.length || addresses.some((record) => !isPublicIp(record.address))) {
      throw new Error('Webhook host resolves to a non-public address.')
    }
    return addresses
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/** DNS-pinned HTTPS POST. TLS verification stays enabled and redirects are never followed. */
export async function postJsonHttps(
  rawUrl: string,
  payload: unknown,
  options: { allowedHosts?: readonly string[]; timeoutMs?: number } = {},
): Promise<PostResult> {
  const url = validatePublicHttpsUrl(rawUrl, options.allowedHosts)
  const timeoutMs = Math.max(1000, Math.min(options.timeoutMs ?? 8000, 15000))
  const body = JSON.stringify(payload)
  const bodyBytes = Buffer.byteLength(body)
  if (bodyBytes > 64 * 1024) throw new Error('Webhook payload exceeds 64 KB.')

  const addresses = await resolvePublicAddresses(url.hostname, Math.min(timeoutMs, 5000))
  const target = addresses[0]

  return new Promise<PostResult>((resolve, reject) => {
    let settled = false
    const finish = (result: PostResult) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    const req = httpsRequest({
      hostname: url.hostname,
      port: 443,
      method: 'POST',
      path: url.pathname + url.search,
      headers: {
        'content-type': 'application/json',
        'content-length': String(bodyBytes),
        accept: 'application/json, text/plain, */*',
      },
      lookup: (_hostname, _options, callback) => callback(null, target.address, target.family),
      servername: url.hostname,
      timeout: timeoutMs,
      maxHeaderSize: 16 * 1024,
    }, (response) => {
      const status = response.statusCode ?? 0
      response.destroy()
      finish({ ok: status >= 200 && status < 300, status })
    })
    req.on('timeout', () => req.destroy(new Error('Outbound HTTPS request timed out.')))
    req.on('error', () => {
      if (!settled) {
        settled = true
        reject(new Error('Outbound HTTPS request failed.'))
      }
    })
    req.end(body)
  })
}
