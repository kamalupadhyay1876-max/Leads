import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Today } from '@/components/today'

export const dynamic = 'force-dynamic'

export default async function TodayPage() {
  console.info('[route-diagnostic] app-today-page-render')
  // checked on the server, so the shell never renders for a stranger
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Today />
}
