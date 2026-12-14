'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { PageHead } from './app-shell'
import { LiveStamp } from './live-stamp'

type Lead = { id: string; name: string; phone: string | null; email: string | null; value: number; stage: string; source: string }
const STAGES = ['new', 'contacted', 'qualified', 'won', 'lost'] as const
const nextOf: Record<string, string> = { new: 'contacted', contacted: 'qualified', qualified: 'won', won: '', lost: '' }

export function Pipeline() {
  const [leads, setLeads] = useState<Lead[]>([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [liveAt, setLiveAt] = useState<number | null>(null)
  const [stale, setStale] = useState(false)

  const load = useCallback(async () => {
    const response = await fetch('/api/leads?limit=200')
    if (response.status === 401) { window.location.href = '/login'; return }
    const data = await response.json().catch(() => null)
    if (data) { setLeads(data.items ?? []); setLiveAt(Date.now()); setStale(false) } else { setStale(true) }
  }, [])

  useEffect(() => {
    void load()
    const tick = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 12_000)
    const wake = () => { if (document.visibilityState === 'visible') void load() }
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('focus', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [load])

  const move = async (lead: Lead, stage: string) => {
    if (stage === 'lost') {
      const reason = window.prompt('Why was it lost? (required)')
      if (!reason || reason.trim().length < 3) return
      setBusy(lead.id)
      await fetch('/api/leads', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: lead.id, stage, lostReason: reason.trim() }) })
      setBusy('')
      load()
      return
    }
    setBusy(lead.id)
    const response = await fetch('/api/leads', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: lead.id, stage }) })
    setBusy('')
    if (!response.ok) { const data = await response.json().catch(() => null); setNotice(data?.error?.message ?? 'Could not move that lead.') }
    load()
  }

  return (
    <div>
      <PageHead title="Pipeline" blurb="One column per stage. Move a lead with the arrows. Marking one lost asks for the reason."
        right={<LiveStamp updatedAt={liveAt} stale={stale} inFlight={busy !== ''} onRefresh={() => void load()} />} />
      {notice && <p className="mt-4 rounded-xl bg-accentSoft px-4 py-3 text-[13px] text-ink2">{notice}</p>}

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {STAGES.map((stage) => {
          const items = leads.filter((lead) => lead.stage === stage)
          const total = items.reduce((sum, lead) => sum + lead.value, 0)
          return (
            <section key={stage} className="rounded-xl border border-line bg-surface">
              <header className="border-b border-line2 px-3 py-2">
                <p className="text-[12px] uppercase tracking-wide text-ink3">{stage}</p>
                <p className="text-[13px] text-ink2">{items.length} · ₹{total.toLocaleString('en-IN')}</p>
              </header>
              <ul className="space-y-2 p-2">
                {items.length === 0 && <li className="px-1 py-3 text-[12px] text-ink3">Nothing here.</li>}
                {items.map((lead) => (
                  <li key={lead.id} className="rounded-lg border border-line2 bg-paper px-2.5 py-2">
                    <Link href={`/app/leads/${lead.id}`} className="block truncate text-[13px] text-ink hover:underline">{lead.name}</Link>
                    <p className="truncate text-[11px] text-ink3">{lead.phone || lead.email || '—'}</p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-[11px] tabular text-ink2">{lead.value ? `₹${lead.value.toLocaleString('en-IN')}` : '—'}</span>
                      <span className="flex gap-1">
                        {nextOf[stage] && (
                          <button type="button" disabled={busy === lead.id} onClick={() => move(lead, nextOf[stage])}
                            className="rounded border border-line px-1.5 text-[11px] text-accent disabled:opacity-40" aria-label={`Move ${lead.name} to ${nextOf[stage]}`}>→</button>
                        )}
                        {stage !== 'won' && stage !== 'lost' && (
                          <button type="button" disabled={busy === lead.id} onClick={() => move(lead, 'lost')}
                            className="rounded border border-line px-1.5 text-[11px] text-ink3 disabled:opacity-40" aria-label={`Mark ${lead.name} lost`}>✕</button>
                        )}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
