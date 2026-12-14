'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Data that keeps itself current.
 *
 * Three mechanisms, in the order they matter:
 *   1. poll on an interval while the tab is visible (a CRM left open on a second monitor)
 *   2. revalidate the moment the tab regains focus (the common case: you were on WhatsApp)
 *   3. pause entirely when hidden, so a forgotten tab does not hammer the database
 *
 * If a poll fails the previous data stays on screen and `stale` turns true — a blank table because
 * one request timed out is worse than slightly old rows with a visible warning.
 */
export type LiveState<T> = {
  data: T | null
  error: string | null
  updatedAt: number | null
  stale: boolean
  refresh: () => void
  inFlight: boolean
}

export function useLive<T>(url: string, options: { intervalMs?: number; enabled?: boolean } = {}): LiveState<T> {
  const { intervalMs = 10_000, enabled = true } = options
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [stale, setStale] = useState(false)
  const [inFlight, setInFlight] = useState(false)
  const alive = useRef(true)
  const busy = useRef(false)

  const refresh = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setInFlight(true)
    try {
      const response = await fetch(url, { headers: { 'x-live': '1' }, cache: 'no-store' })
      if (response.status === 401) { window.location.href = '/login'; return }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const body = (await response.json()) as T
      if (!alive.current) return
      setData(body)
      setError(null)
      setStale(false)
      setUpdatedAt(Date.now())
    } catch (problem) {
      if (!alive.current) return
      // keep whatever is on screen, and say it may be out of date
      setError(problem instanceof Error ? problem.message : 'network')
      setStale(true)
    } finally {
      busy.current = false
      if (alive.current) setInFlight(false)
    }
  }, [url])

  useEffect(() => {
    alive.current = true
    if (!enabled) return
    void refresh()

    const tick = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, intervalMs)

    const wake = () => { if (document.visibilityState === 'visible') void refresh() }
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', wake)
    // a tab that comes back from sleep should not wait for the interval
    window.addEventListener('online', wake)

    return () => {
      alive.current = false
      window.clearInterval(tick)
      window.removeEventListener('focus', wake)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [refresh, intervalMs, enabled])

  return { data, error, updatedAt, stale, refresh, inFlight }
}

/** "Updated 4s ago" — and when a poll fails, it says so instead of lying. */
export function describeAge(updatedAt: number | null, stale: boolean): string {
  if (stale) return 'Reconnecting'
  if (!updatedAt) return 'Loading'
  const seconds = Math.round((Date.now() - updatedAt) / 1000)
  if (seconds < 5) return 'Live'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.round(seconds / 60)
  return `${minutes}m ago`
}
