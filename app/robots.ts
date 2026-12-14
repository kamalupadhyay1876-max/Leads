import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL ?? 'http://localhost:3000'
  return {
    rules: [
      { userAgent: '*', allow: ['/', '/help', '/login', '/signup'], disallow: ['/app', '/api', '/join', '/reset', '/forgot'] },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
