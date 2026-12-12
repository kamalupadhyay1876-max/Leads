import type { Metadata } from 'next'
import { LeadDetail } from '@/components/lead-detail'

export const metadata: Metadata = { robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <LeadDetail id={id} />
}
