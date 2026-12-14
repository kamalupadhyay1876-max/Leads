import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Workspace } from '@/components/workspace'

export const dynamic = 'force-dynamic'

export default async function InboxPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Workspace initialTab="inbox" />
}
