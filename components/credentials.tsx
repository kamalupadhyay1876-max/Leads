'use client'

import { useCallback, useEffect, useState } from 'react'

type Row = { key: string; label: string; group: string; secret: boolean; source: 'app' | 'environment' | 'missing'; hint: string; updatedAt: string | null }

/**
 * Credentials live here, not in Railway variables. Saved values are encrypted and never returned —
 * this screen only ever knows where a key came from and its last four characters.
 */
export function Credentials() {
  const [rows, setRows] = useState<Row[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const response = await fetch('/api/settings', { cache: 'no-store' })
    if (response.status === 401) { window.location.href = '/login'; return }
    const body = await response.json().catch(() => null)
    setRows(body?.items ?? [])
  }, [])

  useEffect(() => { void load() }, [load])

  const save = async (key: string) => {
    setBusy(true); setNote('')
    const response = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, value }) })
    const body = await response.json().catch(() => null)
    setBusy(false)
    if (!response.ok) { setNote(body?.error?.message ?? 'Could not save that.'); return }
    setNote('Saved and encrypted. Nothing to redeploy.')
    setEditing(null); setValue(''); void load()
  }

  const remove = async (key: string) => {
    setBusy(true)
    await fetch(`/api/settings?key=${encodeURIComponent(key)}`, { method: 'DELETE' })
    setBusy(false); void load()
  }

  const groups = [...new Set(rows.map((row) => row.group))]

  return (
    <div className="border-t border-line pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-medium text-ink">Credentials</h2>
          <p className="mt-1 max-w-[46rem] text-[13px] leading-relaxed text-ink2">
            Your own provider keys, entered once. Encrypted with the workspace key, masked everywhere, and replaceable without a redeploy.
          </p>
        </div>
        <span className="rounded-full border border-line px-2.5 py-1 text-[11px] text-ink2">
          {rows.filter((row) => row.source !== 'missing').length} of {rows.length} set
        </span>
      </div>

      {note && <p className="mt-3 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] text-ink2">{note}</p>}

      <div className="mt-5 space-y-6">
        {groups.map((group) => (
          <div key={group}>
            <p className="text-[11px] uppercase tracking-[0.08em] text-ink3">{group}</p>
            <div className="mt-2 divide-y divide-line border-t border-line">
              {rows.filter((row) => row.group === group).map((row) => (
                <div key={row.key} className="grid grid-cols-1 gap-x-4 gap-y-2 py-3 sm:grid-cols-12 sm:items-center">
                  <p className="text-[13px] text-ink sm:col-span-4">{row.label}</p>
                  <p className="text-[12px] tabular text-ink3 sm:col-span-3">
                    {row.source === 'missing' ? 'not set' : row.source === 'app' ? `saved · ${row.hint}` : `from host · ${row.hint}`}
                  </p>
                  <div className="sm:col-span-5 sm:justify-self-end">
                    {editing === row.key ? (
                      <div className="flex items-center gap-2">
                        <input autoFocus type={row.secret ? 'password' : 'text'} value={value} onChange={(event) => setValue(event.target.value)}
                          placeholder="Paste the value" className="w-44 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12px] outline-none focus:border-accent" />
                        <button type="button" disabled={busy} onClick={() => void save(row.key)} className="rounded-lg bg-ink px-3 py-1.5 text-[12px] text-canvas disabled:opacity-50">Save</button>
                        <button type="button" onClick={() => { setEditing(null); setValue('') }} className="text-[12px] text-ink2">Cancel</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 text-[12px]">
                        <button type="button" onClick={() => { setEditing(row.key); setValue('') }} className="text-ink underline decoration-line underline-offset-4">
                          {row.source === 'missing' ? 'Add' : 'Replace'}
                        </button>
                        {row.source === 'app' && <button type="button" disabled={busy} onClick={() => void remove(row.key)} className="text-danger">Remove</button>}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
