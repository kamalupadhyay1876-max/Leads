import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { one } from '@/lib/db'
import { Billing } from '@/components/billing'

export const metadata: Metadata = { title: 'Plan and payment' }
export const dynamic = 'force-dynamic'

export default async function BillingPage() {
  const session = await getSession().catch(() => null)
  if (!session) redirect('/login')
  const workspace = await one<{ plan: string }>(`select plan from workspaces where id = $1`, [session.workspaceId]).catch(() => null)
  // the UPI id belongs to the platform, not the customer
  const vpa = process.env.UPI_VPA ?? 'leads@upi'
  const payee = process.env.UPI_PAYEE ?? 'LEads'
  return <Billing plan={workspace?.plan ?? 'trial'} vpa={vpa} payee={payee} role={session.role} />
}
