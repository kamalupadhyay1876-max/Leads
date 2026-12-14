'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

type Snapshot = {
  health: { ok: boolean; database: string } | null
  overview: { counts?: { total: number; waiting: number }; attention?: { id: string; title: string; body: string; href: string; cta: string }[] } | null
  connectors: { connected?: { id: string; kind: string; label: string; status: string; lastEventAt: string | null }[] } | null
  bots: { bots?: { channel: string; status: string; last_error: string | null }[] } | null
  workflows: { items?: { id: string; name: string; enabled: boolean; runs: string; last_run: string | null }[] } | null
  audit: { items?: { actor: string; action: string; target: string | null; created_at: string }[] } | null
}

function Status({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] ${ok === true ? 'bg-[#EAF3EE] text-[#245C40]' : ok === false ? 'bg-[#F8ECE8] text-[#963F2D]' : 'bg-surface text-ink3'}`}><span className={`h-1.5 w-1.5 rounded-full ${ok === true ? 'bg-[#2F8056]' : ok === false ? 'bg-[#B44C35]' : 'bg-ink3'}`} />{children}</span>
}

export function Monitoring() {
  const [data, setData] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState<Date | null>(null)

  const load = useCallback(async () => {
    try {
      const paths = ['/api/health','/api/overview','/api/connectors','/api/bots','/api/workflows','/api/audit']
      const responses = await Promise.all(paths.map(path => fetch(path, { cache: 'no-store' })))
      if (responses.some(r => r.status === 401)) { window.location.href = '/login'; return }
      const bodies = await Promise.all(responses.map(async r => r.ok ? r.json() : null))
      setData({ health: bodies[0], overview: bodies[1], connectors: bodies[2], bots: bodies[3], workflows: bodies[4], audit: bodies[5] })
      setError('')
      setUpdated(new Date())
    } catch {
      setError('Could not refresh monitoring data. Check your connection and try again.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 30_000)
    return () => window.clearInterval(timer)
  }, [load])

  const connectors = data?.connectors?.connected ?? []
  const bots = data?.bots?.bots ?? []
  const workflows = data?.workflows?.items ?? []
  const events = data?.audit?.items ?? []
  const activeFlows = workflows.filter(item => item.enabled).length
  const liveBots = bots.filter(item => item.status === 'live' || item.status === 'ready').length
  const attention = data?.overview?.attention ?? []
  const metric = (label: string, value: string | number, note: string) => <div className="rounded-xl border border-line bg-surface/50 p-4"><p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink3">{label}</p><p className="mt-2 text-[26px] font-semibold leading-none tracking-tight tabular-nums text-ink">{value}</p><p className="mt-2 text-[11px] text-ink3">{note}</p></div>

  return <div>
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-5">
      <div><p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink3">Workspace</p><h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-ink">Activity & health</h1><p className="mt-1 max-w-[42rem] text-[13px] leading-relaxed text-ink2">A practical view of your lead channels, bots, automations and recent workspace activity.</p></div>
      <div className="flex items-center gap-3"><span className="text-[11px] text-ink3">{updated ? `Updated ${updated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : 'Loading status'}</span><button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border border-line px-3 py-2 text-[12px] text-ink2 transition-colors hover:border-ink/30 disabled:opacity-50">{loading ? 'Refreshing…' : 'Refresh'}</button></div>
    </header>
    {error && <p role="alert" className="mb-4 rounded-lg border border-line px-3 py-2 text-[12px] text-danger">{error}</p>}
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metric('Total leads', data?.overview?.counts?.total ?? '—', 'Across this workspace')}
      {metric('Need follow-up', data?.overview?.counts?.waiting ?? '—', 'New leads waiting over 24 hours')}
      {metric('Connected sources', connectors.length, 'Active connector records')}
      {metric('Running automations', activeFlows, `${workflows.length} configured`)}
    </section>
    <section className="mt-7 grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-line p-4">
        <div className="flex items-center justify-between"><h2 className="text-[14px] font-semibold text-ink">Platform health</h2><Status ok={data?.health ? data.health.ok : null}>{data?.health?.ok ? 'Operational' : data?.health ? 'Needs attention' : 'Checking'}</Status></div>
        <div className="mt-4 flex items-center justify-between border-t border-line py-3 text-[13px]"><span className="text-ink2">Application API</span><Status ok={data?.health ? true : null}>{data?.health ? 'Responding' : 'Checking'}</Status></div>
        <div className="flex items-center justify-between border-t border-line py-3 text-[13px]"><span className="text-ink2">PostgreSQL</span><Status ok={data?.health ? data.health.database === 'postgres' : null}>{data?.health?.database ?? 'Checking'}</Status></div>
        <p className="mt-2 text-[11px] leading-relaxed text-ink3">This checks application and database reachability. It does not claim that third-party providers are healthy.</p>
      </div>
      <div className="rounded-xl border border-line p-4">
        <div className="flex items-center justify-between"><h2 className="text-[14px] font-semibold text-ink">Needs attention</h2><span className="text-[11px] text-ink3">{attention.length} items</span></div>
        {attention.length ? <div className="mt-3 divide-y divide-line border-t border-line">{attention.slice(0,5).map(item => <Link key={item.id} href={item.href} className="flex items-start justify-between gap-3 py-3"><span><span className="block text-[12px] font-medium text-ink">{item.title}</span><span className="mt-1 block text-[11px] leading-relaxed text-ink3">{item.body}</span></span><span className="shrink-0 text-[11px] text-ink underline underline-offset-4">{item.cta}</span></Link>)}</div> : <p className="mt-4 border-t border-line pt-4 text-[12px] text-ink2">No open alerts reported by the workspace overview.</p>}
      </div>
    </section>
    <section className="mt-7 grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-line p-4">
        <div className="flex items-center justify-between"><h2 className="text-[14px] font-semibold text-ink">Lead sources</h2><Link href="/app/connectors" className="text-[11px] text-ink2 underline underline-offset-4">Manage sources</Link></div>
        {connectors.length ? <div className="mt-3 divide-y divide-line border-t border-line">{connectors.map(item => <div key={item.id} className="flex items-center justify-between gap-3 py-3"><span><span className="block text-[12px] text-ink">{item.label}</span><span className="mt-0.5 block text-[10px] text-ink3">{item.kind}{item.lastEventAt ? ` · last event ${new Date(item.lastEventAt).toLocaleString('en-IN')}` : ' · no event recorded'}</span></span><Status ok={item.status === 'active'}>{item.status}</Status></div>)}</div> : <p className="mt-4 border-t border-line pt-4 text-[12px] text-ink3">No sources connected yet. Connect a form or channel to start receiving leads.</p>}
      </div>
      <div className="rounded-xl border border-line p-4">
        <div className="flex items-center justify-between"><h2 className="text-[14px] font-semibold text-ink">Bots & automations</h2><div className="flex gap-3"><Link href="/bots" className="text-[11px] text-ink2 underline underline-offset-4">Bots</Link><Link href="/automations" className="text-[11px] text-ink2 underline underline-offset-4">Automations</Link></div></div>
        <div className="mt-3 divide-y divide-line border-t border-line">
          {bots.map(bot => <div key={bot.channel} className="flex items-center justify-between py-3 text-[12px]"><span className="capitalize text-ink">{bot.channel} bot</span><Status ok={bot.status === 'live' || bot.status === 'ready'}>{bot.status.replace(/_/g,' ')}</Status></div>)}
          {workflows.slice(0,4).map(flow => <div key={flow.id} className="flex items-center justify-between gap-3 py-3 text-[12px]"><span className="truncate text-ink">{flow.name}<span className="ml-2 text-[10px] text-ink3">{flow.runs} runs</span></span><Status ok={flow.enabled}>{flow.enabled ? 'Enabled' : 'Paused'}</Status></div>)}
          {!bots.length && !workflows.length && <p className="py-3 text-[12px] text-ink3">No bots or automations configured.</p>}
        </div>
      </div>
    </section>
    <section className="mt-7 rounded-xl border border-line p-4">
      <div className="flex items-center justify-between"><h2 className="text-[14px] font-semibold text-ink">Recent workspace activity</h2><span className="text-[10px] text-ink3">Latest 100 events</span></div>
      {events.length ? <div className="mt-3 divide-y divide-line border-t border-line">{events.slice(0,12).map((event,index) => <div key={`${event.created_at}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5"><span className="text-[12px] text-ink">{event.action.replace(/[._]/g,' ')}</span><span className="text-[11px] text-ink3">{event.actor} · {new Date(event.created_at).toLocaleString('en-IN')}</span></div>)}</div> : <p className="mt-4 border-t border-line pt-4 text-[12px] text-ink3">No activity has been recorded yet.</p>}
    </section>
  </div>
}
