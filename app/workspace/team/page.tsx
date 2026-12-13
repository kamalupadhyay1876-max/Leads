import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Team } from '@/components/team'

export const dynamic = 'force-dynamic'

export default async function TeamPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (!['owner', 'admin'].includes(session.role)) redirect('/workspace')
  return <Team />
}
