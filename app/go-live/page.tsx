import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { GoLive } from '@/components/go-live'

export const metadata: Metadata = { title: 'Go live' }
export const dynamic = 'force-dynamic'

export default async function GoLivePage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <GoLive workspace={session.workspaceName} callbackPath={`/api/bots/webhook/${session.workspaceId}`} />
}
