import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Today } from '@/components/today'
import { headers } from 'next/headers'

export const dynamic = 'force-dynamic'

export default async function TodayPage() {
  const requestHeaders = await headers()
  console.info(`[route-diagnostic] app-today-page-render path=${JSON.stringify(requestHeaders.get('x-leads-original-path'))}`)
  // checked on the server, so the shell never renders for a stranger
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Today />
}
