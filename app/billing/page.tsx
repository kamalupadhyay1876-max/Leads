'use client'

import { useEffect, useMemo, useState } from 'react'

type BillingData = {
  settings?: { upi_id: string | null; payee_name: string | null; instructions: string }
  subscription?: { plan_code: string; status: string; current_period_end: string } | null
  requests: Array<{ id: string; plan_code: string; amount_paise: number; upi_reference: string; status: string; review_note?: string | null }>
  plans: Array<{ code: string; amountPaise: number }>
}

const money = (paise: number) => (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })

export default function BillingPage() {
  const [data, setData] = useState<BillingData | null>(null)
  const [plan, setPlan] = useState('starter')
  const [utr, setUtr] = useState('')
  const [payer, setPayer] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function load() {
    const response = await fetch('/api/billing', { cache: 'no-store' })
    const body = await response.json().catch(() => ({}))
    if (response.ok) setData(body)
    else setNotice(body?.error?.message || 'Could not load billing.')
  }

  useEffect(() => { void load() }, [])

  const selectedPlan = data?.plans.find((item) => item.code === plan)
  const amount = selectedPlan?.amountPaise ?? 0
  const upiUri = useMemo(() => {
    const upiId = data?.settings?.upi_id?.trim()
    if (!upiId || !amount) return ''
    const params = new URLSearchParams({
      pa: upiId,
      pn: data?.settings?.payee_name?.trim() || 'LEads',
      am: (amount / 100).toFixed(2),
      cu: 'INR',
      tn: `LEads ${plan} subscription`,
    })
    return `upi://pay?${params.toString()}`
  }, [data?.settings?.upi_id, data?.settings?.payee_name, amount, plan])
  const qrUrl = upiUri
    ? `https://quickchart.io/qr?size=240&margin=2&text=${encodeURIComponent(upiUri)}`
    : ''

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    const response = await fetch('/api/billing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planCode: plan, upiReference: utr, payerName: payer }),
    })
    const body = await response.json().catch(() => ({}))
    setBusy(false)
    setNotice(response.ok
      ? 'Payment reference submitted. Subscription activates only after manual bank verification.'
      : body?.error?.message || 'Could not submit payment reference.')
    if (response.ok) {
      setUtr('')
      await load()
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-6 sm:py-10">
      <p className="text-xs uppercase tracking-[.18em] text-ink3">Account</p>
      <h1 className="mt-2 text-2xl font-semibold">Plan & billing</h1>
      <p className="mt-2 text-sm text-ink2">UPI payments are manually checked against the merchant bank credit before activation.</p>

      {data && <>
        <section className="mt-6 rounded-2xl border border-line p-5">
          <p className="text-xs uppercase tracking-wider text-ink3">Current subscription</p>
          <p className="mt-2 text-lg font-medium capitalize">{data.subscription?.plan_code || 'Free'} · {data.subscription?.status || 'active'}</p>
          {data.subscription?.current_period_end && <p className="mt-1 text-xs text-ink3">Renews / ends {new Date(data.subscription.current_period_end).toLocaleDateString('en-IN')}</p>}
        </section>

        <section className="mt-6 rounded-2xl border border-line p-5 sm:p-6">
          <h2 className="text-base font-semibold">Pay by UPI</h2>
          <p className="mt-1 text-sm text-ink2">{data.settings?.instructions}</p>

          <label className="mt-5 block text-sm font-medium" htmlFor="plan">Choose a plan</label>
          <select id="plan" value={plan} onChange={(event) => setPlan(event.target.value)} className="mt-2 w-full rounded-xl border border-line bg-surface p-3 text-sm">
            {data.plans.map((item) => <option key={item.code} value={item.code}>{item.code} — ₹{money(item.amountPaise)} / month</option>)}
          </select>

          <div className="mt-5 grid gap-5 sm:grid-cols-[240px_1fr] sm:items-center">
            <div className="flex min-h-[240px] items-center justify-center rounded-xl bg-white p-3">
              {qrUrl
                ? <img src={qrUrl} width="216" height="216" alt="UPI payment QR code" className="h-[216px] w-[216px]" />
                : <p className="px-4 text-center text-sm text-ink3">UPI QR will appear after the platform owner configures the UPI ID.</p>}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-ink3">Amount to pay</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">₹{money(amount)}</p>
              <p className="mt-3 text-sm text-ink2">Payee: <strong>{data.settings?.payee_name || 'Not configured'}</strong></p>
              <p className="mt-1 break-all text-sm text-ink2">UPI ID: <strong>{data.settings?.upi_id || 'Not configured'}</strong></p>
              {upiUri && <a href={upiUri} className="mt-4 inline-flex rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-white">Open UPI app</a>}
              <p className="mt-3 text-xs text-ink3">The QR encodes the merchant UPI ID and selected plan amount. The QR image is generated by QuickChart; no customer details are included.</p>
            </div>
          </div>

          <form onSubmit={submit} className="mt-6 grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
            <label className="text-sm sm:col-span-2">Payer name
              <input required maxLength={80} value={payer} onChange={(event) => setPayer(event.target.value)} placeholder="Name shown in your UPI app" className="mt-1.5 w-full rounded-xl border border-line bg-surface p-3 text-sm" />
            </label>
            <label className="text-sm sm:col-span-2">UPI UTR / transaction reference
              <input required minLength={6} maxLength={80} value={utr} onChange={(event) => setUtr(event.target.value)} placeholder="Enter transaction reference after paying" className="mt-1.5 w-full rounded-xl border border-line bg-surface p-3 text-sm" />
            </label>
            <button disabled={busy || !data.settings?.upi_id} className="rounded-xl bg-accent px-4 py-3 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-2">
              {busy ? 'Submitting…' : 'Submit payment for verification'}
            </button>
          </form>
        </section>

        <section className="mt-7">
          <h2 className="font-medium">Payment history</h2>
          <div className="mt-3 divide-y divide-line rounded-xl border border-line px-4">
            {data.requests.length === 0 && <p className="py-5 text-sm text-ink3">No payment requests yet.</p>}
            {data.requests.map((request) => <div key={request.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
              <span>{request.plan_code} · ₹{money(request.amount_paise)} · {request.upi_reference}</span>
              <span className="capitalize text-ink2">{request.status}{request.review_note ? ` — ${request.review_note}` : ''}</span>
            </div>)}
          </div>
        </section>
      </>}

      {notice && <p role="status" className="mt-4 rounded-xl bg-accentSoft px-4 py-3 text-sm text-ink2">{notice}</p>}
    </main>
  )
}
