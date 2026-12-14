import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Monitoring } from '@/components/monitoring'

export const dynamic = 'force-dynamic'

export default async function MonitoringPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Monitoring />
}
