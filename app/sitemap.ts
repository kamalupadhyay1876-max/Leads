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

export default function sitemap(): MetadataRoute.Sitemap {
  const base = publicBaseUrl()
  const now = new Date()
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'monthly', priority: 1 },
    { url: `${base}/help`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/signup`, lastModified: now, changeFrequency: 'yearly', priority: 0.7 },
    { url: `${base}/login`, lastModified: now, changeFrequency: 'yearly', priority: 0.5 },
  ]
}
