import type { MetadataRoute } from 'next'

export const dynamic = 'force-dynamic'

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? 'http://localhost:3000'
  return {
    rules: [
      { userAgent: '*', allow: ['/', '/help'], disallow: ['/app', '/api', '/join', '/reset', '/forgot', '/verify', '/platform'] },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
