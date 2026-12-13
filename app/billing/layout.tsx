import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { AppShell } from '@/components/app-shell'

export const dynamic = 'force-dynamic'

export default async function BillingLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'owner') redirect('/workspace')
  return <AppShell>{children}</AppShell>
}
