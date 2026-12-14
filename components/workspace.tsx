'use client'

import { useCallback, useEffect, useState } from 'react'
import { LiveStamp } from './live-stamp'
import { useRouter } from 'next/navigation'
import { maskPhone } from '@/lib/privacy'
import { Credentials } from './credentials'
import { WorkspaceSettings } from './workspace-settings'

type Lead = { id: string; source: string; name: string; phone: string | null; email: string | null; company: string | null; value: number; stage: string; notes: string; created_at: string }
type Available = { kind: string; name: string; blurb: string; oauth: boolean; missing: string[] }
type Connected = { id: string; kind: string; label: string; status: string; hookUrl: string | null; lastEventAt: string | null }
type ApiKey = { id: string; label: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null }
type AuditRow = { actor: string; action: string; target: string | null; ip: string | null; created_at: string }

const STAGES = ['new', 'contacted', 'qualified', 'won', 'lost'] as const
const stageColour: Record<string, string> = { new: 'text-ink', contacted: 'text-warn', qualified: 'text-accent', won: 'text-accent', lost: 'text-ink3' }

export function Workspace({ initialTab = 'inbox' }: { initialTab?: 'inbox' | 'connectors' | 'settings' }) {
  const router = useRouter()
  const [tab] = useState<'inbox' | 'connectors' | 'settings'>(initialTab)
  const [me, setMe] = useState<{ user: { name: string; email: string; role: string }; workspace: { id: string; name: string } } | null>(null)
  const [leads, setLeads] = useState<Lead[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [available, setAvailable] = useState<Available[]>([])
  const [connected, setConnected] = useState<Connected[]>([])
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState('')
  const [newKey, setNewKey] = useState('')
  const [draft, setDraft] = useState({ name: '', phone: '', email: '', value: '', notes: '' })
  const [csv, setCsv] = useState('')
  const [busy, setBusy] = useState(false)
  const [maskPhones, setMaskPhones] = useState(true)
  const [liveAt, setLiveAt] = useState<number | null>(null)
  const [stale, setStale] = useState(false)
  const [open, setOpen] = useState<Lead | null>(null)
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)
  const [testing, setTesting] = useState<string | null>(null)
  const [copied, setCopied] = useState('')

  const api = useCallback(async (path: string, init?: RequestInit) => {
    const response = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
    if (response.status === 401) { router.push('/login'); return null }
    const data = await response.json().catch(() => null)
    return response.ok ? data : (setNotice(data?.error?.message ?? 'Something failed.'), null)
  }, [router])

  const loadLeads = useCallback(async () => {
    const params = new URLSearchParams()
    if (filter) params.set('stage', filter)
    if (search) params.set('search', search)
    params.set('offset', String(offset))
    const data = await api(`/api/leads?${params.toString()}`)
    if (data) {
      setLeads((current) => (offset === 0 ? data.items ?? [] : [...current, ...(data.items ?? [])]))
      setCounts(data.counts ?? {})
      setTotal(data.total ?? 0)
      setLiveAt(Date.now())
      setStale(false)
    } else {
      // keep the rows on screen and say they may be out of date
      setStale(true)
    }
  }, [api, filter, search, offset])

  const loadConnectors = useCallback(async () => {
    const data = await api('/api/connectors')
    if (data) { setAvailable(data.available ?? []); setConnected(data.connected ?? []) }
  }, [api])

  const loadKeys = useCallback(async () => {
    const [keyData, auditData] = await Promise.all([api('/api/apikeys'), api('/api/audit')])
    if (keyData) setKeys(keyData.items ?? [])
    if (auditData) setAudit(auditData.items ?? [])
  }, [api])

  useEffect(() => {
    api('/api/auth').then((data) => { if (data) setMe(data) })
  }, [api])
  useEffect(() => { setOffset(0) }, [filter, search])
  useEffect(() => { loadLeads() }, [loadLeads])
  useEffect(() => { loadConnectors(); loadKeys() }, [loadConnectors, loadKeys])

  // the preference the owner set in Settings: if they turned masking off, the list shows the number
  useEffect(() => {
    fetch('/api/workspace', { cache: 'no-store' })
      .then((response) => response.json().catch(() => null))
      .then((body) => { if (typeof body?.workspace?.prefs?.maskPhones === 'boolean') setMaskPhones(body.workspace.prefs.maskPhones) })
      .catch(() => undefined)
  }, [])

  // keep the inbox current: poll while visible, revalidate on focus, pause when hidden
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (document.visibilityState === 'visible') { void loadLeads(); void loadConnectors() }
    }, 12_000)
    const wake = () => { if (document.visibilityState === 'visible') { void loadLeads(); void loadConnectors() } }
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      window.clearInterval(tick)
      window.removeEventListener('focus', wake)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [loadLeads, loadConnectors])

  const move = async (id: string, stage: string) => {
    await api('/api/leads', { method: 'PATCH', body: JSON.stringify({ id, stage }) })
    loadLeads()
  }

  const addLead = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    const data = await api('/api/leads', { method: 'POST', body: JSON.stringify({ ...draft, value: Number(draft.value || 0), source: 'manual' }) })
    setBusy(false)
    if (data) { setDraft({ name: '', phone: '', email: '', value: '', notes: '' }); setNotice('Lead added.'); loadLeads() }
  }

  const importCsv = async () => {
    if (!csv.trim()) return setNotice('Paste a CSV first.')
    setBusy(true)
    const data = await api('/api/import', { method: 'POST', body: JSON.stringify({ csv }) })
    setBusy(false)
    if (data) { setNotice(`Imported ${data.imported}, skipped ${data.skipped}.`); setCsv(''); loadLeads() }
  }

  const connect = async (kind: string) => {
    const data = await api('/api/connectors', { method: 'POST', body: JSON.stringify({ kind, label: available.find((item) => item.kind === kind)?.name ?? kind }) })
    if (!data) return
    if (data.next) { window.location.href = data.next; return }
    setNotice(data.connector?.hookUrl ? `Ready. Your intake URL is ${window.location.origin}${data.connector.hookUrl}` : 'Connector created.')
    loadConnectors()
  }

  const revoke = async (id: string) => {
    await api(`/api/connectors?id=${id}`, { method: 'DELETE' })
    loadConnectors()
  }

  const createKey = async () => {
    const data = await api('/api/apikeys', { method: 'POST', body: JSON.stringify({ label: 'server key' }) })
    if (data) { setNewKey(data.key); loadKeys() }
  }

  const revokeKey = async (id: string) => {
    await api(`/api/apikeys?id=${id}`, { method: 'DELETE' })
    loadKeys()
  }

  const exportCsv = () => {
    const params = new URLSearchParams()
    if (filter) params.set('stage', filter)
    window.location.href = `/api/leads/export?${params.toString()}`
  }

  const testConnector = async (id: string) => {
    setTesting(id)
    const data = await api('/api/connectors/test', { method: 'POST', body: JSON.stringify({ id }) })
    setTesting(null)
    if (data) { setNotice(data.note ?? 'Test lead created.'); loadLeads(); loadConnectors() }
  }

  const copy = async (value: string, label: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(label); setTimeout(() => setCopied(''), 1600) } catch { setNotice('Copy failed — select the text instead.') }
  }

  const removeLead = async (id: string) => {
    await api(`/api/leads?id=${id}`, { method: 'DELETE' })
    setOpen(null)
    setOffset(0)
    loadLeads()
  }

  const signOutEverywhere = async () => {
    await fetch('/api/auth/sessions', { method: 'DELETE' })
    router.push('/login')
  }

  const signOut = async () => {
    await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) })
    router.push('/login')
  }

  return (
    <div>
      {notice && <p className="mt-4 rounded-xl bg-accentSoft px-4 py-3 text-[13px] text-ink2">{notice}</p>}

      {tab === 'inbox' && (
        <section className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setFilter('')} className={`rounded-lg px-3 py-1.5 text-[13px] ${!filter ? 'bg-accentSoft text-ink' : 'text-ink2 hover:text-ink'}`}>
              All {Object.values(counts).reduce((sum, n) => sum + n, 0) || ''}
            </button>
            {STAGES.map((stage) => (
              <button key={stage} type="button" onClick={() => setFilter(stage)} className={`rounded-lg px-3 py-1.5 text-[13px] capitalize ${filter === stage ? 'bg-accentSoft text-ink' : 'text-ink2 hover:text-ink'}`}>
                {stage} {counts[stage] ? counts[stage] : ''}
              </button>
            ))}
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or phone"
              className="ml-auto w-56 rounded-xl border border-line bg-surface px-3 py-1.5 text-[13px] outline-none focus:border-accent" />
            <LiveStamp updatedAt={liveAt} stale={stale} inFlight={busy} onRefresh={() => { void loadLeads(); void loadConnectors() }} />
          </div>

          <div className="mt-4 space-y-2 sm:hidden">
            {leads.length === 0 && <p className="rounded-xl border border-line bg-surface px-4 py-8 text-center text-[13px] text-ink3">No leads yet. Connect a source below, or add one by hand.</p>}
            {leads.map((lead) => (
              <button key={lead.id} type="button" onClick={() => setOpen(lead)} className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-left">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-[15px] text-ink">{lead.name}</span>
                  <span className="shrink-0 text-[13px] tabular text-ink2">{lead.value ? `₹${lead.value.toLocaleString('en-IN')}` : '—'}</span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-3">
                  <span className="truncate text-[13px] text-ink3">
                    {maskPhones ? (maskPhone(lead.phone) || maskPhone(lead.email) || '—') : (lead.phone || lead.email || '—')}
                  </span>
                  <span className={`shrink-0 text-[12px] capitalize ${stageColour[lead.stage] ?? ''}`}>{lead.stage}</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <span className="rounded-md bg-line2 px-2 py-0.5 text-[11px] text-ink2">{lead.source}</span>
                  <span className="text-[11px] text-ink3">{new Date(lead.created_at).toLocaleDateString('en-IN')}</span>
                </div>
              </button>
            ))}
          </div>

          {leads.length < total && (
            <div className="mt-4 text-center">
              <button type="button" onClick={() => setOffset(offset + 50)} className="rounded-xl border border-line px-4 py-2 text-[13px] text-ink2 hover:text-ink">
                Load more ({total - leads.length} left)
              </button>
            </div>
          )}

          <div className="mt-5 hidden overflow-x-auto sm:block">
            <table className="hidden w-full min-w-[720px] text-left text-[14px] sm:table">
              <thead>
                <tr className="text-[12px] uppercase tracking-wide text-ink3">
                  <th className="pb-2 pr-4 font-normal">Name</th>
                  <th className="pb-2 pr-4 font-normal">Contact</th>
                  <th className="pb-2 pr-4 font-normal">Source</th>
                  <th className="pb-2 pr-4 font-normal">Value</th>
                  <th className="pb-2 pr-4 font-normal">Stage</th>
                  <th className="pb-2 font-normal">Added</th>
                </tr>
              </thead>
              <tbody>
                {leads.length === 0 && (
                  <tr><td colSpan={6} className="py-10 text-center text-[13px] text-ink3">No leads yet. Connect a source, or add one by hand below.</td></tr>
                )}
                {leads.map((lead) => (
                  <tr key={lead.id} onClick={() => setOpen(lead)} className="cursor-pointer border-t border-line2 hover:bg-line2/40">
                    <td className="py-3 pr-4">
                      <p className="text-ink">{lead.name}</p>
                      {lead.company && <p className="text-[12px] text-ink3">{lead.company}</p>}
                    </td>
                    <td className="py-3 pr-4 text-[13px] text-ink2">
                      <p>{maskPhones ? (maskPhone(lead.phone) || '—') : (lead.phone || '—')}</p>
                      <p className="text-ink3">{maskPhones ? maskPhone(lead.email) : (lead.email || '')}</p>
                    </td>
                    <td className="py-3 pr-4"><span className="rounded-md bg-line2 px-2 py-0.5 text-[12px] text-ink2">{lead.source}</span></td>
                    <td className="py-3 pr-4 tabular text-ink2">{lead.value ? `₹${lead.value.toLocaleString('en-IN')}` : '—'}</td>
                    <td className="py-3 pr-4">
                      <select value={lead.stage} onChange={(event) => move(lead.id, event.target.value)}
                        className={`rounded-md border border-line bg-surface px-2 py-1 text-[13px] capitalize ${stageColour[lead.stage] ?? ''}`}>
                        {STAGES.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
                      </select>
                    </td>
                    <td className="py-3 text-[12px] text-ink3">{new Date(lead.created_at).toLocaleDateString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 border-t border-line pt-8 lg:grid-cols-2">
            <form onSubmit={addLead}>
              <p className="text-[15px] font-medium">Add a lead by hand</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Name" required className="rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-accent" />
                <input value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} placeholder="Phone" className="rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-accent" />
                <input value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} placeholder="Email" type="email" className="rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-accent" />
                <input value={draft.value} onChange={(event) => setDraft({ ...draft, value: event.target.value })} placeholder="Value ₹" inputMode="numeric" className="rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-accent" />
              </div>
              <textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="What they asked for" rows={2} className="mt-3 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] outline-none focus:border-accent" />
              <button type="submit" disabled={busy} className="mt-3 rounded-xl bg-accent px-4 py-2 text-[14px] text-white disabled:opacity-50">Add lead</button>
            </form>

            <div>
              <p className="text-[15px] font-medium">Import a CSV</p>
              <p className="mt-1 text-[13px] text-ink2">Header row, then one lead per line. Name, phone, email and value are matched automatically.</p>
              <textarea value={csv} onChange={(event) => setCsv(event.target.value)} rows={5} placeholder={'name,phone,email,value\nRavi Sharma,+919812345678,ravi@example.com,45000'}
                className="mt-3 w-full rounded-xl border border-line bg-surface px-3 py-2 font-mono text-[12px] outline-none focus:border-accent" />
              <button type="button" onClick={importCsv} disabled={busy} className="mt-3 rounded-xl border border-line px-4 py-2 text-[14px] text-ink disabled:opacity-50">Import</button>
            </div>
          </div>
        </section>
      )}

      {tab === 'connectors' && (
        <section className="mt-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {available.map((item) => (
              <div key={item.kind} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[15px] font-medium">{item.name}</p>
                  {item.missing.length > 0 && <span className="rounded-md bg-line2 px-2 py-0.5 text-[11px] text-ink3">needs credentials</span>}
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink2">{item.blurb}</p>
                {item.missing.length > 0 ? (
                  <p className="mt-3 rounded-lg bg-line2 px-3 py-2 font-mono text-[11px] text-ink2">Set on the server: {item.missing.join(', ')}</p>
                ) : (
                  <button type="button" onClick={() => connect(item.kind)} className="mt-3 rounded-xl bg-accent px-3.5 py-2 text-[13px] text-white">
                    {item.oauth ? 'Connect' : 'Create'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <p className="mt-10 text-[13px] uppercase tracking-wide text-ink3">Connected</p>
          {connected.length === 0 ? (
            <p className="mt-3 text-[14px] text-ink2">Nothing connected yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line2">
              {connected.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-[14px] text-ink">{item.label} <span className="text-[12px] text-ink3">· {item.kind} · {item.status}</span></p>
                    {item.hookUrl && (
                      <p className="mt-1 truncate font-mono text-[12px] text-ink2">{typeof window !== 'undefined' ? window.location.origin : ''}{item.hookUrl}</p>
                    )}
                    {item.hookUrl && <p className="text-[11px] text-ink3">POST JSON or form data here. That URL is the credential — keep it private.</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    {item.hookUrl && (
                      <button type="button" onClick={() => testConnector(item.id)} disabled={testing === item.id} className="text-[13px] text-accent disabled:opacity-50">
                        {testing === item.id ? 'Sending…' : 'Send a test lead'}
                      </button>
                    )}
                    {item.hookUrl && (
                      <button type="button" onClick={() => copy(`${typeof window !== 'undefined' ? window.location.origin : ''}${item.hookUrl ?? ''}`, item.id)} className="text-[13px] text-ink2 hover:text-ink">
                        {copied === item.id ? 'Copied' : 'Copy URL'}
                      </button>
                    )}
                    <button type="button" onClick={() => revoke(item.id)} className="text-[13px] text-danger">Disconnect</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'settings' && (
        <section className="mt-6 space-y-8">
          <WorkspaceSettings />
          <Credentials />
        </section>
      )}

      {tab === 'settings' && (
        <section className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-2">
          <div>
            <p className="text-[15px] font-medium">API keys</p>
            <p className="mt-1 text-[13px] text-ink2">For server-to-server posting. The full key is shown once; only a hash is stored.</p>
            <button type="button" onClick={createKey} className="mt-3 rounded-xl bg-accent px-4 py-2 text-[14px] text-white">Create a key</button>
            <button type="button" onClick={signOutEverywhere} className="mt-3 ml-2 rounded-xl border border-line px-4 py-2 text-[14px] text-ink">Sign out everywhere</button>
            {newKey && (
              <p className="mt-3 break-all rounded-lg bg-accentSoft px-3 py-2 font-mono text-[12px] text-ink">{newKey}</p>
            )}
            <ul className="mt-4 divide-y divide-line2">
              {keys.map((key) => (
                <li key={key.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-mono text-[13px] text-ink">{key.prefix}…</p>
                    <p className="text-[11px] text-ink3">{key.revoked_at ? 'revoked' : `created ${new Date(key.created_at).toLocaleDateString('en-IN')}`}</p>
                  </div>
                  {!key.revoked_at && <button type="button" onClick={() => revokeKey(key.id)} className="text-[13px] text-danger">Revoke</button>}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[15px] font-medium">Audit log</p>
            <p className="mt-1 text-[13px] text-ink2">Sign-ins, connector changes, key events and lead changes.</p>
            <ul className="mt-3 space-y-2">
              {audit.map((row, index) => (
                <li key={index} className="flex items-baseline justify-between gap-3 text-[12px]">
                  <span className="text-ink2">{row.action}</span>
                  <span className="truncate text-ink3">{row.actor}</span>
                  <span className="shrink-0 text-ink3">{new Date(row.created_at).toLocaleString('en-IN')}</span>
                </li>
              ))}
              {audit.length === 0 && <li className="text-[13px] text-ink3">Nothing yet.</li>}
            </ul>
          </div>
        </section>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Lead ${open.name}`}>
          <button type="button" aria-label="Close" onClick={() => setOpen(null)} className="absolute inset-0 bg-ink/20" />
          <div className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface px-5 py-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[13px] text-ink3">{open.source} · {new Date(open.created_at).toLocaleString('en-IN')}</p>
                <h2 className="mt-1 text-[20px] font-medium tracking-tight">{open.name}</h2>
                {open.company && <p className="text-[13px] text-ink3">{open.company}</p>}
              </div>
              <button type="button" onClick={() => setOpen(null)} className="text-[13px] text-ink3 hover:text-ink">Close</button>
            </div>

            <div className="mt-6 space-y-4">
              <Row label="Phone" value={open.phone || '—'} action={open.phone ? () => copy(open.phone ?? '', 'phone') : undefined} actionLabel={copied === 'phone' ? 'Copied' : 'Copy'} />
              <Row label="Email" value={open.email || '—'} action={open.email ? () => copy(open.email ?? '', 'email') : undefined} actionLabel={copied === 'email' ? 'Copied' : 'Copy'} />
              <div>
                <p className="text-[12px] uppercase tracking-wide text-ink3">Stage</p>
                <select value={open.stage} onChange={(event) => { move(open.id, event.target.value); setOpen({ ...open, stage: event.target.value }) }}
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] capitalize">
                  {STAGES.map((stage) => <option key={stage} value={stage}>{stage}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="lead-value" className="text-[12px] uppercase tracking-wide text-ink3">Value ₹</label>
                <input id="lead-value" defaultValue={open.value || ''} inputMode="numeric"
                  onBlur={async (event) => {
                    const value = Number(event.target.value || 0)
                    if (value !== open.value) { await api('/api/leads', { method: 'PATCH', body: JSON.stringify({ id: open.id, value }) }); setOpen({ ...open, value }); loadLeads() }
                  }}
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] tabular" />
              </div>
              <div>
                <label htmlFor="lead-notes" className="text-[12px] uppercase tracking-wide text-ink3">Notes</label>
                <textarea id="lead-notes" defaultValue={open.notes} rows={5} placeholder="What they asked for, what you quoted, when to follow up"
                  onBlur={async (event) => {
                    if (event.target.value !== open.notes) { await api('/api/leads', { method: 'PATCH', body: JSON.stringify({ id: open.id, notes: event.target.value }) }); setOpen({ ...open, notes: event.target.value }) }
                  }}
                  className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[14px] leading-relaxed" />
                <p className="mt-1 text-[11px] text-ink3">Saved when you click away.</p>
              </div>
            </div>

            <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
              <button type="button" onClick={() => removeLead(open.id)} className="text-[13px] text-danger">Delete lead</button>
              <a href={`tel:${(open.phone ?? '').replace(/\s/g, '')}`} className="rounded-xl bg-accent px-4 py-2 text-[13px] text-white">Call</a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Row({ label, value, action, actionLabel }: { label: string; value: string; action?: () => void; actionLabel?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[12px] uppercase tracking-wide text-ink3">{label}</p>
        <p className="truncate text-[14px] text-ink">{value}</p>
      </div>
      {action && <button type="button" onClick={action} className="shrink-0 text-[12px] text-accent">{actionLabel}</button>}
    </div>
  )
}
