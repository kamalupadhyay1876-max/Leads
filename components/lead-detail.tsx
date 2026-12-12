'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

type Lead = {
  id: string; source: string; name: string; phone: string | null; email: string | null; company: string | null
  value: number; stage: string; notes: string; created_at: string; updated_at: string
  lost_reason: string; first_contact_at: string | null; payload: Record<string, unknown>
}
const STAGES = ['new', 'contacted', 'qualified', 'won', 'lost'] as const

export function LeadDetail({ id }: { id: string }) {
  const router = useRouter()
  const [lead, setLead] = useState<Lead | null>(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [notes, setNotes] = useState('')
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')

  const load = useCallback(async () => {
    const response = await fetch(`/api/leads/${id}`)
    if (response.status === 401) { router.push('/login'); return }
    const data = await response.json().catch(() => null)
    if (!response.ok) { setError(data?.error?.message ?? 'Could not load that lead.'); return }
    setLead(data.lead); setNotes(data.lead.notes ?? ''); setValue(String(data.lead.value ?? 0)); setReason(data.lead.lost_reason ?? '')
  }, [id, router])

  useEffect(() => { load() }, [load])

  const patch = async (body: Record<string, unknown>) => {
    const response = await fetch('/api/leads', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...body }) })
    const data = await response.json().catch(() => null)
    if (!response.ok) { setError(data?.error?.fields?.lostReason ?? data?.error?.message ?? 'Could not save.'); return false }
    setError(''); setSaved('Saved'); setTimeout(() => setSaved(''), 1500); load(); return true
  }

  if (error && !lead) return <p className="rounded-xl border border-line px-4 py-3 text-[13px] text-danger">{error}</p>
  if (!lead) return <p className="text-[13px] text-ink3">Loading…</p>

  return (
    <div>
      <nav className="text-[12px] text-ink3"><Link href="/app" className="hover:text-ink">Inbox</Link><span className="mx-2">/</span>{lead.source}</nav>

      <header className="mt-2 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <h1 className="text-[22px] font-medium tracking-tight">{lead.name}</h1>
          <p className="mt-1 text-[13px] text-ink3">
            {lead.company ? `${lead.company} · ` : ''}added {new Date(lead.created_at).toLocaleString('en-IN')}
            {lead.first_contact_at ? ` · first contacted ${new Date(lead.first_contact_at).toLocaleString('en-IN')}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {saved && <span className="text-[12px] text-accent">{saved}</span>}
          <a href={`tel:${(lead.phone ?? '').replace(/\s/g, '')}`} className="rounded-xl bg-accent px-4 py-2 text-[13px] text-white">Call</a>
        </div>
      </header>

      {error && <p className="mt-4 rounded-xl bg-accentSoft px-4 py-3 text-[13px] text-danger">{error}</p>}

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[12px] uppercase tracking-wide text-ink3">Phone</p>
              <p className="mt-0.5 text-[14px] text-ink">{lead.phone || '—'}</p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-wide text-ink3">Email</p>
              <p className="mt-0.5 truncate text-[14px] text-ink">{lead.email || '—'}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="stage" className="text-[12px] uppercase tracking-wide text-ink3">Stage</label>
              <select id="stage" value={lead.stage} onChange={(event) => patch({ stage: event.target.value, ...(event.target.value === 'lost' ? { lostReason: reason } : {}) })}
                className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] capitalize">
                {STAGES.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="value" className="text-[12px] uppercase tracking-wide text-ink3">Value ₹</label>
              <input id="value" value={value} inputMode="numeric" onChange={(event) => setValue(event.target.value)} onBlur={() => patch({ value: Number(value || 0) })}
                className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] tabular" />
            </div>
          </div>

          {lead.stage === 'lost' && (
            <div>
              <label htmlFor="reason" className="text-[12px] uppercase tracking-wide text-ink3">Why it was lost</label>
              <input id="reason" value={reason} onChange={(event) => setReason(event.target.value)} onBlur={() => patch({ lostReason: reason })}
                placeholder="Price, timing, went with another studio" className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px]" />
            </div>
          )}

          <div>
            <label htmlFor="notes" className="text-[12px] uppercase tracking-wide text-ink3">Notes</label>
            <textarea id="notes" value={notes} onChange={(event) => setNotes(event.target.value)} onBlur={() => patch({ notes })} rows={7}
              placeholder="What they asked for, what you quoted, when to follow up" className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] leading-relaxed" />
            <p className="mt-1 text-[11px] text-ink3">Saved when you click away.</p>
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-xl border border-line bg-surface p-4">
            <p className="text-[12px] uppercase tracking-wide text-ink3">What came in</p>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-ink2">
{JSON.stringify(lead.payload ?? {}, null, 2)}
            </pre>
          </div>
          <p className="mt-3 text-[12px] text-ink3">Source: {lead.source} · updated {new Date(lead.updated_at).toLocaleString('en-IN')}</p>
        </aside>
      </div>
    </div>
  )
}
