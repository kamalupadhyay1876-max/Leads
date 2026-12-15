'use client'

import { useCallback, useEffect, useState } from 'react'
import { PLANS, planFor, rupees, type PlanId } from '@/lib/plans'

type Payment = { id: string; plan: string; amount_paise: number; utr: string; status: string; created_at: string }

/** A real UPI intent, rendered as an SVG QR on the server so no third-party script is involved. */
export function Billing({ plan, vpa, payee, role }: { plan: string; vpa: string; payee: string; role: string }) {
  const [chosen, setChosen] = useState<PlanId | 'trial_test'>('trial_test')
  const [qr, setQr] = useState('')
  const [utr, setUtr] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [history, setHistory] = useState<Payment[]>([])

  const amount = chosen === 'trial_test' ? 100 : (PLANS.find((item) => item.id === chosen)?.pricePaise ?? 0)
  const upi = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(payee)}&am=${(amount / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`LEads ${chosen === 'trial_test' ? '₹1 test payment' : chosen}`)}`

  const load = useCallback(async () => {
    const response = await fetch('/api/payments', { cache: 'no-store' })
    if (response.status === 401) { window.location.href = '/login'; return }
    const body = await response.json().catch(() => null)
    setHistory(body?.items ?? [])
  }, [])

  useEffect(() => { void load() }, [load])

  // the QR is drawn client-side from the same UPI string the button uses, so both always match
  useEffect(() => {
    let cancelled = false
    import('qrcode').then(async ({ default: QR }) => {
      const svg = await QR.toString(upi, { type: 'svg', margin: 1, width: 220, color: { dark: '#14161A', light: '#FFFFFF' } })
      if (!cancelled) setQr(svg)
    }).catch(() => undefined)
    return () => { cancelled = true }
  }, [upi])

  const submit = async () => {
    setBusy(true); setMessage('')
    const response = await fetch('/api/payments', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ plan: chosen, utr, note }),
    })
    const body = await response.json().catch(() => null)
    setBusy(false)
    if (!response.ok) { setMessage(body?.error?.message ?? 'Could not submit that.'); return }
    setMessage(body?.note ?? 'Submitted.')
    setUtr(''); setNote(''); void load()
  }

  return (
    <div className="mx-auto w-full max-w-[1000px] px-5 py-12 sm:px-8">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Billing</p>
      <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.6rem)] leading-tight tracking-[-0.02em]">Your plan</h1>
      <p className="mt-2 text-[14px] text-ink2">
        Currently on <span className="text-ink">{planFor(plan).name}</span> — {planFor(plan).leadsPerMonth.toLocaleString('en-IN')} leads a month,
        {' '}{planFor(plan).seats} seats. Pay by UPI, paste the reference, and the plan switches on once we check it.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button type="button" onClick={() => setChosen('trial_test')} className={`rounded-xl border p-4 text-left transition-colors ${chosen === 'trial_test' ? 'border-ink bg-ink text-canvas' : 'border-line hover:border-ink/40'}`}><p className="text-[13px]">UPI test payment</p><p className="mt-1 text-[20px] tabular">₹1</p><p className={`mt-2 text-[12px] leading-relaxed ${chosen === 'trial_test' ? 'text-canvas/75' : 'text-ink2'}`}>Real ₹1 transfer. Tests UPI submission only; does not upgrade the plan.</p></button>
        {PLANS.map((item) => {
          const active = chosen === item.id
          const current = plan === item.id
          return (
            <button key={item.id} type="button" disabled={item.id === 'trial'} onClick={() => setChosen(item.id)}
              className={`rounded-xl border p-4 text-left transition-colors ${active ? 'border-ink bg-ink text-canvas' : 'border-line hover:border-ink/40'} ${item.id === 'trial' ? 'opacity-60' : ''}`}>
              <p className="text-[13px]">{item.name}{current ? ' · current' : ''}</p>
              <p className="mt-1 text-[20px] tabular">{item.pricePaise === 0 ? 'Free' : rupees(item.pricePaise)}</p>
              <p className={`mt-2 text-[12px] leading-relaxed ${active ? 'text-canvas/75' : 'text-ink2'}`}>{item.blurb}</p>
            </button>
          )
        })}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 border-t border-line pt-8 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Scan to pay</p>
          <div className="mt-3 w-[220px] rounded-xl border border-line bg-white p-3">
            {qr ? <div dangerouslySetInnerHTML={{ __html: qr }} /> : <div className="h-[196px] w-[196px] animate-none bg-surface" />}
          </div>
          <p className="mt-2 text-[12px] text-ink2">{payee} · {vpa}</p>
          <p className="mt-1 text-[12px] tabular text-ink3">{rupees(amount)}</p>
          <a href={upi} className="mt-3 inline-block text-[12px] text-ink underline decoration-line underline-offset-4">Open in a UPI app</a>
        </div>

        <div className="lg:col-span-8">
          <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Already paid?</p>
          <p className="mt-2 text-[13px] leading-relaxed text-ink2">
            Paste the 12-digit UPI reference. A ₹1 test payment only checks the payment submission flow; it does not activate a paid plan. Paid plan requests are reviewed separately.
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input value={utr} onChange={(event) => setUtr(event.target.value.replace(/\D/g, '').slice(0, 12))} inputMode="numeric"
              placeholder="UPI reference, 12 digits"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-[13px] tabular outline-none focus:border-accent sm:w-56" />
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note (optional)"
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-[13px] outline-none focus:border-accent sm:w-64" />
            <button type="button" disabled={busy || utr.length !== 12 || role === 'member'} onClick={() => void submit()}
              className="rounded-xl bg-ink px-5 py-2.5 text-[13px] text-canvas disabled:opacity-40">
              {busy ? 'Submitting…' : 'Submit payment'}
            </button>
          </div>
          {role === 'member' && <p className="mt-2 text-[12px] text-ink3">Only an owner or admin can submit a payment.</p>}
          {message && <p className="mt-3 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] text-ink2">{message}</p>}

          {history.length > 0 && (
            <div className="mt-8">
              <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Submitted</p>
              <div className="mt-2 divide-y divide-line border-t border-line">
                {history.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-[13px]">
                    <span className="tabular text-ink">{item.utr}</span>
                    <span className="text-ink2">{item.plan} · {rupees(item.amount_paise)}</span>
                    <span className={item.status === 'approved' ? 'text-[#1B4D3E]' : item.status === 'rejected' ? 'text-danger' : 'text-ink3'}>{item.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
