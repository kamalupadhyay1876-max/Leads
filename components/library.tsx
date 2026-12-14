'use client'

import { useCallback, useEffect, useState } from 'react'

type Item = { id: string; name: string; category: string; blurb: string; needs: string[]; missing: string[]; installed: boolean; needsConfig: boolean }

/** The library is the point of the whole thing: install, add the two keys it asks for, done. */
export function Library({ role }: { role: string }) {
  const [items, setItems] = useState<Item[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')
  const [filter, setFilter] = useState('All')

  const load = useCallback(async () => {
    const response = await fetch('/api/blueprints', { cache: 'no-store' })
    if (response.status === 401) { window.location.href = '/login'; return }
    const body = await response.json().catch(() => null)
    setItems(body?.items ?? [])
  }, [])

  useEffect(() => { void load() }, [load])

  const install = async (item: Item) => {
    setBusy(item.id); setNote('')
    const response = await fetch('/api/blueprints', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ blueprintId: item.id }) })
    const body = await response.json().catch(() => null)
    setBusy('')
    setNote(response.ok ? body?.note ?? 'Installed.' : body?.error?.message ?? 'Could not install that.')
    void load()
  }

  const categories = ['All', ...Array.from(new Set(items.map((item) => item.category)))]
  const visible = filter === 'All' ? items : items.filter((item) => item.category === filter)

  return (
    <div className="mx-auto w-full max-w-[1100px] px-5 py-12 sm:px-8">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Library</p>
      <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.6rem)] leading-tight tracking-[-0.02em]">Ready-made automations</h1>
      <p className="mt-2 max-w-[48rem] text-[14px] leading-relaxed text-ink2">
        Install one and it is done. Each card names the credentials it needs, and says whether you already have them.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {categories.map((category) => (
          <button key={category} type="button" onClick={() => setFilter(category)}
            className={`rounded-full border px-3 py-1.5 text-[12px] transition-colors ${filter === category ? 'border-ink bg-ink text-canvas' : 'border-line text-ink2 hover:border-ink/40'}`}>
            {category}
          </button>
        ))}
      </div>

      {note && <p className="mt-5 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] text-ink2">{note}</p>}

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visible.map((item) => (
          <div key={item.id} className="flex flex-col rounded-xl border border-line p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[14px] text-ink">{item.name}</p>
              <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-[0.08em] text-ink3">{item.category}</span>
            </div>
            <p className="mt-2 flex-1 text-[12px] leading-relaxed text-ink2">{item.blurb}</p>

            <p className="mt-3 text-[11px] text-ink3">
              {item.needsConfig ? 'Needs one field after installing: your endpoint URL. ' : ''}
              {item.needs.length === 0
                ? 'Needs no credentials'
                : item.missing.length === 0
                  ? `Ready · ${item.needs.length} credential${item.needs.length === 1 ? '' : 's'} already set`
                  : `Missing: ${item.missing.join(', ')}`}
            </p>

            <button type="button" disabled={item.installed || busy === item.id || role === 'member'} onClick={() => void install(item)}
              className={`mt-3 rounded-lg px-3 py-2 text-[12px] transition-colors ${item.installed ? 'border border-line text-ink3' : 'bg-ink text-canvas'} disabled:opacity-60`}>
              {item.installed ? 'Installed' : busy === item.id ? 'Installing…' : 'Install'}
            </button>
          </div>
        ))}
      </div>

      {role === 'member' && <p className="mt-4 text-[12px] text-ink3">Only an owner or admin can install automations.</p>}
    </div>
  )
}
