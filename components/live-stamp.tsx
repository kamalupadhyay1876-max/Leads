'use client'

import { useEffect, useState } from 'react'
import { describeAge } from '@/lib/use-live'

/**
 * The smallest honest status indicator: a dot and how old the data is. Not a spinner, not a
 * "syncing…" banner — the page is usable the whole time, so the only question is staleness.
 */
export function LiveStamp({ updatedAt, stale, inFlight, onRefresh }: { updatedAt: number | null; stale: boolean; inFlight: boolean; onRefresh: () => void }) {
  const [, setTick] = useState(0)

  // re-render every 5s so the age text does not freeze
  useEffect(() => {
    const id = window.setInterval(() => setTick((value) => value + 1), 5000)
    return () => window.clearInterval(id)
  }, [])

  const label = describeAge(updatedAt, stale)
  return (
    <button type="button" onClick={onRefresh} title="Refresh now"
      className="inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-[11px] text-ink2 transition-colors hover:border-ink/30 hover:text-ink">
      <span className={`h-1.5 w-1.5 rounded-full ${stale ? 'bg-[#9B3B24]' : inFlight ? 'bg-ink3' : 'bg-[#1B4D3E]'}`} />
      {label}
    </button>
  )
}
