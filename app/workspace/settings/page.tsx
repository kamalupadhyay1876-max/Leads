import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Workspace } from '@/components/workspace'

export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (!['owner', 'admin'].includes(session.role)) redirect('/workspace')
  return <Workspace initialTab="settings" />
}
