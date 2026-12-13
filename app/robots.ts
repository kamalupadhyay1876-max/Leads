import type { MetadataRoute } from 'next'

export const dynamic = 'force-dynamic'

function publicBaseUrl() {
  const configured = process.env.APP_URL
    || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : 'http://localhost:3000')
  try {
    return new URL(configured).origin
  } catch {
    return process.env.NODE_ENV === 'production'
      ? 'https://leads-production-b3c80853.up.railway.app'
      : 'http://localhost:3000'
  }
}

export default function robots(): MetadataRoute.Robots {
  const base = publicBaseUrl()
  return {
    rules: [
      { userAgent: '*', allow: ['/', '/help', '/login', '/signup'], disallow: ['/app', '/api', '/join', '/reset', '/forgot', '/setup', '/platform', '/workspace', '/billing'] },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
