import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { PlatformConsole } from '@/components/platform-console'

export const metadata: Metadata = { title: 'Platform console', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function PlatformPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  // a workspace owner is not a platform admin; this page is the other authority entirely
  if (!session.isPlatformAdmin) redirect('/app')
  return <PlatformConsole />
}
