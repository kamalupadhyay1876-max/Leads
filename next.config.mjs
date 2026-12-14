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
  // Emit one deterministic stylesheet for the App Router instead of route-fragmented CSS chunks.
  // This keeps the global Tailwind bundle attached to the HTML in the production Docker image.
  experimental: { cssChunking: false },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
