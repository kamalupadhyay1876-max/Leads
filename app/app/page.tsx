import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Today } from '@/components/today'
import { headers } from 'next/headers'
import Home from '../page'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers()
  const originalPath = requestHeaders.get('x-leads-original-path') ?? ''
  // This route can be selected by a proxy rewrite for the public root. Metadata must follow
  // the original request path just like the page body and layout authorization guard do.
  if (originalPath === '/app' || originalPath.startsWith('/app/')) {
    return { title: 'Workspace', robots: { index: false, follow: false } }
  }
  const base = new URL(process.env.APP_URL ?? 'http://localhost:3000')
  return {
    title: { absolute: 'LEads — every lead in one place' },
    description: 'Connect your forms, sheets, ads and WhatsApp. Every lead lands in one inbox with the source attached.',
    robots: { index: true, follow: true },
    alternates: { canonical: new URL('/', base).toString() },
  }
}

export default async function TodayPage() {
  const requestHeaders = await headers()
  const originalPath = requestHeaders.get('x-leads-original-path') ?? ''
  // The workspace route must not hijack a public URL if a proxy/router ever resolves the
  // wrong page module. Reuse the exact public home component; no duplicate UI is introduced.
  if (originalPath !== '/app' && !originalPath.startsWith('/app/')) return <Home />
  // checked on the server, so the shell never renders for a stranger
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Today />
}
