import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Today } from '@/components/today'
import { headers } from 'next/headers'
import Home from '../page'

export const dynamic = 'force-dynamic'

export default async function TodayPage() {
  const requestHeaders = await headers()
  const originalPath = requestHeaders.get('x-leads-original-path') ?? ''
  // The workspace route must not hijack a public URL if a proxy/router ever resolves the
  // wrong page module. Reuse the exact public home component; no duplicate UI is introduced.
  if (originalPath !== '/app' && !originalPath.startsWith('/app/')) return <Home />
  console.info(`[route-diagnostic] app-today-page-render path=${JSON.stringify(originalPath)}`)
  // checked on the server, so the shell never renders for a stranger
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Today />
}
