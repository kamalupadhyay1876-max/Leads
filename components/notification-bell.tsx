'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'

type Item = { id: string; kind: string; title: string; body: string; href: string | null; read_at: string | null; created_at: string }

/** The bell: unread count, a short feed, and a way to clear it. Polls every 30s, pauses when hidden. */
export function NotificationBell() {
  const [items, setItems] = useState<Item[]>([])
  const [unread, setUnread] = useState(0)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const response = await fetch('/api/notifications', { cache: 'no-store' })
    if (!response.ok) return
    const body = await response.json().catch(() => null)
    setItems(body?.items ?? [])
    setUnread(body?.unread ?? 0)
  }, [])

  useEffect(() => {
    void load()
    const tick = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 30_000)
    const wake = () => { if (document.visibilityState === 'visible') void load() }
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', wake)
    return () => { window.clearInterval(tick); window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake) }
  }, [load])

  useEffect(() => {
    const click = (event: MouseEvent) => { if (open && box.current && !box.current.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', click)
    return () => document.removeEventListener('mousedown', click)
  }, [open])

  const markAll = async () => {
    await fetch('/api/notifications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ all: true }) })
    void load()
  }

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        className="relative grid h-8 w-8 place-items-center rounded-full border border-line text-[13px] text-ink2 transition-colors hover:border-ink/40 hover:text-ink">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#9B3B24]" />}
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-[320px] rounded-xl border border-line bg-canvas shadow-sm">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Notifications</p>
            {unread > 0 && <button type="button" onClick={() => void markAll()} className="text-[11px] text-ink2 underline decoration-line underline-offset-4">Mark all read</button>}
          </div>
          <div className="max-h-[320px] overflow-y-auto">
            {items.length === 0 && <p className="px-3 py-6 text-center text-[12px] text-ink3">Nothing yet.</p>}
            {items.map((item) => {
              const inner = (
                <>
                  <p className={`text-[12px] ${item.read_at ? 'text-ink2' : 'text-ink'}`}>{item.title}</p>
                  {item.body && <p className="mt-0.5 text-[11px] leading-relaxed text-ink3">{item.body}</p>}
                </>
              )
              return (
                <div key={item.id} className={`border-b border-line px-3 py-2.5 ${item.read_at ? '' : 'bg-surface'}`}>
                  {item.href ? <Link href={item.href} onClick={() => setOpen(false)} className="block">{inner}</Link> : inner}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
