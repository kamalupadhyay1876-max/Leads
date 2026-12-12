/** @type {import('next').NextConfig} */
// CSP is set per request in middleware.ts with a nonce.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
]

const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // The workspace lives in app/workspace but is served at /app. A folder literally named "app" inside
  // the app dir collides with the /app project root on Railway and its layout wraps every page.
  async rewrites() {
    return [{ source: '/app', destination: '/workspace' }, { source: '/app/:path*', destination: '/workspace/:path*' }]
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
