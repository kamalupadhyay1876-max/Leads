import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { Library } from '@/components/library'

export const metadata: Metadata = { title: 'Blueprint library' }
export const dynamic = 'force-dynamic'

export default async function LibraryPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  return <Library role={session.role} />
}
