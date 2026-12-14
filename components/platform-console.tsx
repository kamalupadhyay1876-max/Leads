'use client'

import { useCallback, useEffect, useState } from 'react'
import { rupees } from '@/lib/plans'

type Totals = { businesses: string; users: string; suspended: string; verified: string; leads: string; pending_payments: string }
type Business = { id: string; name: string; slug: string; plan: string; created_at: string; suspended_at: string | null; owner_email: string | null; seats: string; leads: string }
type Payment = { id: string; plan: string; amount_paise: number; utr: string; status: string; business: string; created_at: string }

/**
 * The platform console shows health, not somebody else's customer records: counts, plans, seats and
 * payment queues. Opening a business's leads is not something this screen can do.
 */
export function PlatformConsole() {
  const [totals, setTotals] = useState<Totals | null>(null)
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const [overview, queue] = await Promise.all([
      fetch('/api/platform/overview', { cache: 'no-store' }).then((r) => r.json().catch(() => null)),
      fetch('/api/platform/payments', { cache: 'no-store' }).then((r) => r.json().catch(() => null)),
    ])
    setTotals(overview?.totals ?? null)
    setBusinesses(overview?.businesses ?? [])
    setPayments(queue?.items ?? [])
  }, [])

  useEffect(() => { void load() }, [load])

  const act = async (url: string, body: Record<string, string>, label: string) => {
    setBusy(label); setNote('')
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const payload = await response.json().catch(() => null)
    setBusy('')
    setNote(response.ok ? 'Done.' : payload?.error?.message ?? 'That did not work.')
    void load()
  }

  const stat = (label: string, value: string | undefined) => (
    <div key={label} className="border-t border-line py-4">
      <p className="text-[11px] uppercase tracking-[0.08em] text-ink3">{label}</p>
      <p className="mt-1 text-[26px] tabular text-ink">{value ?? '—'}</p>
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-12 sm:px-8">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Platform</p>
      <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.6rem)] leading-tight tracking-[-0.02em]">Every business on LEads</h1>
      <p className="mt-2 max-w-[46rem] text-[14px] leading-relaxed text-ink2">
        Counts and plan state across the platform. Customer leads stay inside each workspace and are not readable from here.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-x-8 sm:grid-cols-3 lg:grid-cols-6">
        {stat('Businesses', totals?.businesses)}
        {stat('Users', totals?.users)}
        {stat('Verified', totals?.verified)}
        {stat('Suspended', totals?.suspended)}
        {stat('Leads', totals?.leads)}
        {stat('Payments to review', totals?.pending_payments)}
      </div>

      {note && <p className="mt-6 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] text-ink2">{note}</p>}

      <section className="mt-10">
        <h2 className="text-[15px] font-medium text-ink">Payment queue</h2>
        <div className="mt-2 divide-y divide-line border-t border-line">
          {payments.length === 0 && <p className="py-4 text-[13px] text-ink3">Nothing waiting.</p>}
          {payments.map((payment) => (
            <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-[13px] text-ink">{payment.business}</p>
                <p className="text-[12px] tabular text-ink3">{payment.utr} · {payment.plan} · {rupees(payment.amount_paise)}</p>
              </div>
              {payment.status === 'submitted' ? (
                <div className="flex gap-2">
                  <button type="button" disabled={busy !== ''} onClick={() => void act('/api/platform/payments', { paymentId: payment.id, action: 'approve' }, payment.id)}
                    className="rounded-lg bg-ink px-3 py-1.5 text-[12px] text-canvas disabled:opacity-50">Approve</button>
                  <button type="button" disabled={busy !== ''} onClick={() => void act('/api/platform/payments', { paymentId: payment.id, action: 'reject' }, payment.id)}
                    className="rounded-lg border border-line px-3 py-1.5 text-[12px] text-ink2 disabled:opacity-50">Reject</button>
                </div>
              ) : <span className="text-[12px] text-ink3">{payment.status}</span>}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-[15px] font-medium text-ink">Businesses</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] border-t border-line text-left">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.08em] text-ink3">
                <th className="py-2 font-normal">Business</th>
                <th className="py-2 font-normal">Owner</th>
                <th className="py-2 font-normal">Plan</th>
                <th className="py-2 font-normal text-right">Seats</th>
                <th className="py-2 font-normal text-right">Leads</th>
                <th className="py-2 font-normal text-right">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {businesses.map((business) => (
                <tr key={business.id} className="text-[13px]">
                  <td className="py-2.5 text-ink">{business.name}<span className="ml-2 text-[11px] text-ink3">/{business.slug}</span></td>
                  <td className="py-2.5 text-ink2">{business.owner_email ?? '—'}</td>
                  <td className="py-2.5 text-ink2">{business.plan}</td>
                  <td className="py-2.5 text-right tabular text-ink2">{business.seats}</td>
                  <td className="py-2.5 text-right tabular text-ink2">{business.leads}</td>
                  <td className="py-2.5 text-right">
                    <button type="button" disabled={busy !== ''}
                      onClick={() => void act('/api/platform/workspaces', { workspaceId: business.id, action: business.suspended_at ? 'restore' : 'suspend' }, business.id)}
                      className={`text-[12px] disabled:opacity-50 ${business.suspended_at ? 'text-[#1B4D3E]' : 'text-danger'}`}>
                      {business.suspended_at ? 'Restore' : 'Suspend'}
                    </button>
                  </td>
                </tr>
              ))}
              {businesses.length === 0 && <tr><td colSpan={6} className="py-4 text-[13px] text-ink3">No businesses yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
