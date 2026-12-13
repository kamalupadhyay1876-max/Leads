'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { PageHead } from './app-shell'
import { useLiveRefresh } from './use-live-refresh'

type Report = {
  totals: { leads: number; open: number; won: number; lost: number; winRate: number | null; openValue: number; avgWonValue: number }
  byStage: { stage: string; count: number; value: number; share: number }[]
  bySource: { source: string; total: number; won: number; lost: number; value: number; wonValue: number; winRate: number | null }[]
  cycle: { medianDays: number | null; avgDays: number | null }
  speed: { medianHours: number | null; withinHour: number; contacted: number }
  idle: { id: string; name: string; stage: string; value: number; days: number }[]
  lostReasons: { reason: string; count: number }[]
}

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`

export function Reports() {
  const [data, setData] = useState<Report | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const response = await fetch('/api/reports', { cache: 'no-store' })
    if (response.status === 401) { window.location.href = '/login'; return }
    const body = await response.json().catch(() => null)
    if (!response.ok) throw new Error(body?.error?.message ?? 'Could not load the report.')
    setData(body)
    setError('')
  }, [])
  const { lastUpdated, syncError, refreshing } = useLiveRefresh(load, 30000)

  if ((error || syncError) && !data) return <p role="alert" className="border border-line px-4 py-3 text-[13px] text-danger">{syncError || error}</p>
  if (!data) return <p className="text-[13px] text-ink3">Loading…</p>

  const { totals, byStage, bySource, cycle, speed, idle, lostReasons } = data

  return (
    <div>
      <PageHead title="Reports" blurb="Four numbers that change a decision this week: where leads stop, which source actually pays, how long a deal takes, and who has gone quiet." />

      <p role="status" aria-live="polite" className="mt-3 text-[11px] text-ink3">{syncError || error || (refreshing ? 'Updating report…' : lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Loading report data…')}</p>
      <section className="mt-6 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Leads', value: String(totals.leads) },
          { label: 'Open', value: String(totals.open) },
          { label: 'Win rate', value: totals.winRate === null ? '—' : `${totals.winRate}%` },
          { label: 'Open value', value: money(totals.openValue) },
          { label: 'Avg won', value: totals.won ? money(totals.avgWonValue) : '—' },
          { label: 'Median close', value: cycle.medianDays === null ? '—' : `${cycle.medianDays}d` },
        ].map((item) => (
          <div key={item.label}>
            <p className="text-[12px] text-ink3">{item.label}</p>
            <p className="mt-0.5 text-[22px] tabular text-ink">{item.value}</p>
          </div>
        ))}
      </section>

      <section className="mt-10">
        <h2 className="text-[13px] uppercase tracking-wide text-ink3">Where leads stop</h2>
        <ul className="mt-3 space-y-2">
          {byStage.map((row) => (
            <li key={row.stage} className="flex items-center gap-3">
              <span className="w-20 shrink-0 text-[13px] capitalize text-ink2">{row.stage}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-line2">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(row.share, row.count ? 4 : 0)}%` }} />
              </span>
              <span className="w-24 shrink-0 text-right text-[12px] tabular text-ink3">{row.count} · {row.share}%</span>
              <span className="w-24 shrink-0 text-right text-[12px] tabular text-ink3">{money(row.value)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-[13px] uppercase tracking-wide text-ink3">Which source pays</h2>
        <p className="mt-1 text-[12px] text-ink3">Win rate is closed-won divided by everything closed from that source.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[14px]">
            <thead>
              <tr className="text-[12px] uppercase tracking-wide text-ink3">
                <th className="pb-2 pr-4 font-normal">Source</th>
                <th className="pb-2 pr-4 font-normal">Leads</th>
                <th className="pb-2 pr-4 font-normal">Won</th>
                <th className="pb-2 pr-4 font-normal">Win rate</th>
                <th className="pb-2 font-normal">Won value</th>
              </tr>
            </thead>
            <tbody>
              {bySource.length === 0 && <tr><td colSpan={5} className="py-6 text-[13px] text-ink3">No leads yet.</td></tr>}
              {bySource.map((row) => (
                <tr key={row.source} className="border-t border-line2">
                  <td className="py-2.5 pr-4 text-ink">{row.source}</td>
                  <td className="py-2.5 pr-4 tabular text-ink2">{row.total}</td>
                  <td className="py-2.5 pr-4 tabular text-ink2">{row.won}</td>
                  <td className="py-2.5 pr-4 tabular text-ink2">{row.winRate === null ? '—' : `${row.winRate}%`}</td>
                  <td className="py-2.5 tabular text-ink">{money(row.wonValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <h2 className="text-[13px] uppercase tracking-wide text-ink3">Speed to lead</h2>
          <p className="mt-2 text-[14px] leading-relaxed text-ink2">
            {speed.medianHours === null
              ? 'No lead has been contacted yet.'
              : `Median ${speed.medianHours} hours to first contact, ${speed.withinHour} of ${speed.contacted} inside the first hour.`}
          </p>
          <p className="mt-1 text-[12px] text-ink3">The research is consistent: an hour converts far better than a day.</p>
        </div>
        <div>
          <h2 className="text-[13px] uppercase tracking-wide text-ink3">Gone quiet</h2>
          {idle.length === 0 ? <p className="mt-2 text-[14px] text-ink2">Nothing has been idle for a week.</p> : (
            <ul className="mt-2 divide-y divide-line2">
              {idle.map((row) => (
                <li key={row.id} className="flex items-baseline justify-between gap-3 py-2">
                  <Link href={`/workspace?leadId=${row.id}`} className="truncate text-[13px] text-ink hover:underline">{row.name}</Link>
                  <span className="shrink-0 text-[12px] text-ink3">{row.stage} · {row.days}d</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {lostReasons.length > 0 && (
        <section className="mt-10">
          <h2 className="text-[13px] uppercase tracking-wide text-ink3">Why we lose</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {lostReasons.map((row) => (
              <li key={row.reason} className="rounded-lg bg-line2 px-3 py-1.5 text-[13px] text-ink2">{row.reason} · {row.count}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
