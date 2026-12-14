import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { BotsPanel } from '@/components/bots-panel'

export const metadata: Metadata = { title: 'Bots' }
export const dynamic = 'force-dynamic'

export default async function BotsPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <BotsPanel />
}
