import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { SetupWizard } from '@/components/setup-wizard'

export const metadata: Metadata = { title: 'Set up' }
export const dynamic = 'force-dynamic'

export default async function SetupPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <SetupWizard role={session.role} />
}
