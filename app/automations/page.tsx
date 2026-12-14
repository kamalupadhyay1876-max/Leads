import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Automations } from '@/components/automations'

export const metadata: Metadata = { title: 'Automations' }
export const dynamic = 'force-dynamic'

export default async function AutomationsPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Automations role={session.role} />
}
