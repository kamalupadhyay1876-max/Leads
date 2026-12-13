'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** Refresh server-owned data while the workspace is visible. Never overlap requests. */
export function useLiveRefresh(refresh: () => Promise<void>, intervalMs = 20000) {
  const refreshRef = useRef(refresh)
  const running = useRef(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [syncError, setSyncError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  refreshRef.current = refresh

  const run = useCallback(async () => {
    if (running.current || document.visibilityState !== 'visible' || !navigator.onLine) return
    running.current = true
    setRefreshing(true)
    try {
      await refreshRef.current()
      setLastUpdated(new Date())
      setSyncError('')
    } catch {
      setSyncError('Could not sync the latest server data. Check your connection and retry.')
    } finally {
      running.current = false
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void run()
    const timer = window.setInterval(() => void run(), intervalMs)
    const onVisible = () => { if (document.visibilityState === 'visible') void run() }
    window.addEventListener('focus', onVisible)
    window.addEventListener('online', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('online', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs, run])

  return { lastUpdated, syncError, refreshing }
}
