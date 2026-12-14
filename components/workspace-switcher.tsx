'use client'

import { useEffect, useState } from 'react'

type Workspace = { id: string; name: string; slug: string; role: string; plan: string; suspended_at: string | null }

/** Switching re-points the session, so every page afterwards reads the other workspace. */
export function WorkspaceSwitcher({ active }: { active: string }) {
  const [items, setItems] = useState<Workspace[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch('/api/workspaces', { cache: 'no-store' })
      .then((response) => response.json().catch(() => null))
      .then((body) => setItems(body?.items ?? []))
      .catch(() => undefined)
  }, [])

  if (items.length < 2) return null

  const change = async (workspaceId: string) => {
    if (workspaceId === active) return
    setBusy(true)
    const response = await fetch('/api/workspaces', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workspaceId }),
    })
    if (response.ok) { window.location.href = '/app' } else { setBusy(false) }
  }

  return (
    <select value={active} disabled={busy} onChange={(event) => void change(event.target.value)}
      aria-label="Switch workspace"
      className="rounded-lg border border-line bg-surface px-2 py-1 text-[12px] text-ink2 outline-none focus:border-accent">
      {items.map((item) => (
        <option key={item.id} value={item.id} disabled={Boolean(item.suspended_at)}>
          {item.name}{item.suspended_at ? ' (suspended)' : ''} · {item.role}
        </option>
      ))}
    </select>
  )
}
