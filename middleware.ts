import { NextResponse, type NextRequest } from 'next/server'

/**
 * A per-request nonce for the CSP, so script-src no longer needs 'unsafe-inline'.
 *
 * This is the only thing middleware does. Authorization is deliberately NOT here: middleware-only
 * checks were bypassable in Next.js (CVE-2025-29927), so every route and the workspace layout
 * verify the session themselves.
 */
export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (pathname === '/login' || pathname === '/signup' || pathname === '/') {
    const internalHeaders = [
      'x-middleware-rewrite', 'x-middleware-redirect', 'x-middleware-next',
      'x-middleware-subrequest', 'x-invoke-path', 'x-invoke-query',
      'x-now-route-matches', 'x-nextjs-matched-path',
    ]
    console.info('[route-diagnostic] middleware-pass', {
      pathname,
      method: request.method,
      host: request.headers.get('host'),
      forwardedHost: request.headers.get('x-forwarded-host'),
      forwardedProto: request.headers.get('x-forwarded-proto'),
      originalUrl: request.headers.get('x-original-url'),
      rewriteUrl: request.headers.get('x-rewrite-url'),
      internalHeaders: Object.fromEntries(internalHeaders.map((name) => [name, request.headers.get(name)])),
    })
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const isDev = process.env.NODE_ENV !== 'production'

  let requireHttpsUpgrade = process.env.NODE_ENV === 'production'
  try {
    requireHttpsUpgrade = new URL(process.env.APP_URL ?? '').protocol === 'https:'
  } catch {
    // Local development without APP_URL must remain usable over HTTP.
  }

  const csp = [
    "default-src 'self'",
    // 'strict-dynamic' lets the nonced bootstrap load the rest of the chunks
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Next injects inline style attributes at runtime; style nonces do not cover those
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    ...(requireHttpsUpgrade ? ['upgrade-insecure-requests'] : []),
  ].join('; ')

  const headers = new Headers(request.headers)
  headers.set('x-leads-original-path', pathname)
  headers.set('x-nonce', nonce)
  headers.set('content-security-policy', csp)

  const response = NextResponse.next({ request: { headers } })
  if (pathname === '/login' || pathname === '/signup' || pathname === '/') {
    response.headers.set('x-leads-middleware-pass', '1')
    console.info('[route-diagnostic] middleware-response', {
      pathname,
      status: response.status,
      location: response.headers.get('location'),
      next: response.headers.get('x-middleware-next'),
    })
  }
  response.headers.set('content-security-policy', csp)
  return response
}

export const config = {
  matcher: [
    // everything except static assets and the image optimiser
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
}
