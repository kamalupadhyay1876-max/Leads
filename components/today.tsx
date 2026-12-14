'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

type Overview = {
  counts: { today: number; yesterday: number; week: number; lastweek: number; wonMonth: number; waiting: number; pipeline: number; total: number }
  recent: { id: string; name: string | null; phone: string | null; source: string | null; stage: string | null; value: number | string | null; created_at: string }[]
  attention: { id: string; title: string; body: string; href: string; cta: string; tone: 'warn' | 'info' }[]
  setup: { id: string; label: string; done: boolean }[]
  plan: { id: string; name: string; seats: number; leads: number; used: number }
  bot: { status: string; channel: string } | null
}

const money = (value: number) => value >= 100000 ? `₹${(value / 100000).toFixed(1)}L` : `₹${value.toLocaleString('en-IN')}`

/** A trend, because "4 leads" means nothing without "yesterday it was 9". */
const trend = (now: number, before: number) => {
  if (before === 0 && now === 0) return null
  if (before === 0) return { up: true, text: 'first today' }
  const change = Math.round(((now - before) / before) * 100)
  if (change === 0) return { up: null, text: 'same as before' }
  return { up: change > 0, text: `${change > 0 ? '+' : ''}${change}% vs before` }
}

export function Today() {
  const [data, setData] = useState<Overview | null>(null)
  const [failed, setFailed] = useState(false)
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    setHidden(localStorage.getItem('leads_setup_hidden') === '1')
    const load = () => fetch('/api/overview', { cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) { window.location.href = '/login'; return }
        if (!response.ok) { setFailed(true); return }
        setFailed(false)
        setData(await response.json())
      })
      .catch(() => setFailed(true))
    void load()
    const tick = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 30_000)
    return () => window.clearInterval(tick)
  }, [])

  const hideSetup = () => { localStorage.setItem('leads_setup_hidden', '1'); setHidden(true) }

  if (failed) {
    return (
      <div className="rounded-xl border border-line px-4 py-3 text-[13px] text-danger">
        Could not load today. The page will keep trying — nothing has been lost.
      </div>
    )
  }

  if (!data) {
    return <div className="h-40 rounded-xl border border-line bg-surface/50" aria-busy="true" />
  }

  const { counts, attention, setup, recent } = data
  const done = setup.filter((step) => step.done).length
  const leadTrend = trend(counts.today, counts.yesterday)

  const stat = (label: string, value: string, foot?: { up: boolean | null; text: string } | null) => (
    <div className="border-t border-line pt-3">
      <p className="text-[11px] uppercase tracking-[0.08em] text-ink3">{label}</p>
      <p className="mt-1 text-[26px] leading-none tabular text-ink">{value}</p>
      {foot && <p className={`mt-1.5 text-[11px] ${foot.up === true ? 'text-[#1B4D3E]' : foot.up === false ? 'text-danger' : 'text-ink3'}`}>{foot.text}</p>}
    </div>
  )

  return (
    <div>
      {/* what needs a person, before any number */}
      {attention.length > 0 && (
        <section className="mb-8">
          <h2 className="text-[12px] uppercase tracking-[0.08em] text-ink3">Needs you</h2>
          <div className="mt-2 divide-y divide-line border-t border-line">
            {attention.map((item) => (
              <div key={item.id} className="flex flex-wrap items-baseline justify-between gap-3 py-3">
                <div className="flex items-baseline gap-3">
                  <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${item.tone === 'warn' ? 'bg-[#9B3B24]' : 'bg-ink3'}`} />
                  <div>
                    <p className="text-[13px] text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-ink2">{item.body}</p>
                  </div>
                </div>
                <Link href={item.href} className="text-[12px] text-ink underline decoration-line underline-offset-4">{item.cta}</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {attention.length === 0 && (
        <p className="mb-8 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink2">
          Nothing needs you. The bot is answering, the automations are running, and every lead from the last day has been touched.
        </p>
      )}

      <section className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
        {stat('Leads today', String(counts.today), leadTrend)}
        {stat('Waiting over a day', String(counts.waiting), counts.waiting > 0 ? { up: false, text: 'answer these first' } : { up: null, text: 'all touched' })}
        {stat('Won this month', String(counts.wonMonth))}
        {stat('Open pipeline', money(counts.pipeline), trend(counts.week, counts.lastweek))}
      </section>

      {!hidden && done < setup.length && (
        <section className="mt-8 rounded-xl border border-line p-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13px] text-ink">Setup · {done} of {setup.length}</p>
            <button type="button" onClick={hideSetup} className="text-[11px] text-ink3">Hide</button>
          </div>
          <div className="mt-3 h-px w-full bg-line"><div className="h-px bg-ink transition-all duration-500" style={{ width: `${(done / setup.length) * 100}%` }} /></div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {setup.map((step) => (
              <span key={step.id} className={`text-[12px] ${step.done ? 'text-ink2' : 'text-ink3'}`}>
                {step.done ? '✓' : '○'} {step.label}
              </span>
            ))}
          </div>
          <Link href="/setup" className="mt-3 inline-block text-[12px] text-ink underline decoration-line underline-offset-4">
            {done === 0 ? 'Start setup — four steps' : 'Finish setup'}
          </Link>
        </section>
      )}

      <section className="mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[12px] uppercase tracking-[0.08em] text-ink3">Latest leads</h2>
          <Link href="/app/leads" className="text-[12px] text-ink2 underline decoration-line underline-offset-4">All leads</Link>
        </div>

        {recent.length === 0 ? (
          <div className="mt-2 rounded-xl border border-dashed border-line px-4 py-8 text-center">
            <p className="text-[13px] text-ink">No leads yet.</p>
            <p className="mx-auto mt-1 max-w-[26rem] text-[12px] leading-relaxed text-ink2">
              A lead appears here the moment someone fills a form, messages your WhatsApp, or you add one by hand.
            </p>
            <Link href="/app/connectors" className="mt-3 inline-block rounded-full bg-ink px-4 py-2 text-[12px] text-canvas">Connect a source</Link>
          </div>
        ) : (
          <div className="mt-2 divide-y divide-line border-t border-line">
            {recent.map((lead) => (
              <Link key={lead.id} href={`/app/leads/${lead.id}`} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 transition-colors hover:bg-surface/60">
                <span className="text-[13px] text-ink">{lead.name || lead.phone || 'Unnamed lead'}</span>
                <span className="text-[12px] text-ink3">{lead.source ?? '—'}</span>
                <span className="text-[12px] tabular text-ink2">{lead.stage ?? 'new'}</span>
                <span className="text-[12px] tabular text-ink3">{lead.value ? money(Number(lead.value)) : ''}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
