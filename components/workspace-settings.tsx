'use client'

import { useCallback, useEffect, useState } from 'react'

type Prefs = { notifyNewLead: boolean; notifyStageChange: boolean; notifyPayment: boolean; maskPhones: boolean }

/** The owner's own controls: the name on the door, the clock, and what raises a notification. */
export function WorkspaceSettings() {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [timezone, setTimezone] = useState('Asia/Kolkata')
  const [prefs, setPrefs] = useState<Prefs>({ notifyNewLead: true, notifyStageChange: false, notifyPayment: true, maskPhones: true })
  const [timezones, setTimezones] = useState<string[]>([])
  const [canEdit, setCanEdit] = useState(true)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const response = await fetch('/api/workspace', { cache: 'no-store' })
    if (!response.ok) return
    const body = await response.json().catch(() => null)
    const workspace = body?.workspace
    if (!workspace) return
    setName(workspace.name ?? '')
    setSlug(workspace.slug ?? '')
    setTimezone(workspace.timezone ?? 'Asia/Kolkata')
    setPrefs({ notifyNewLead: true, notifyStageChange: false, notifyPayment: true, maskPhones: true, ...(workspace.prefs ?? {}) })
    setTimezones(body?.timezones ?? [])
    setCanEdit(Boolean(body?.canEdit))
  }, [])

  useEffect(() => { void load() }, [load])

  const save = async (patch: Record<string, unknown>, label: string) => {
    setBusy(true); setNote('')
    const response = await fetch('/api/workspace', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) })
    const body = await response.json().catch(() => null)
    setBusy(false)
    setNote(response.ok ? `${label} saved.` : body?.error?.message ?? 'Could not save that.')
  }

  const toggle = (key: keyof Prefs) => {
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    void save({ prefs: { [key]: next[key] } }, 'Preference')
  }

  return (
    <div className="border-t border-line pt-6">
      <h2 className="text-[15px] font-medium text-ink">Workspace</h2>
      <p className="mt-1 max-w-[46rem] text-[13px] leading-relaxed text-ink2">
        The name your team sees, the clock your numbers use, and what is worth a notification.
      </p>

      <div className="mt-5 space-y-5">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
          <label className="text-[12px] text-ink2 sm:col-span-3">Name</label>
          <div className="flex gap-2 sm:col-span-9">
            <input value={name} disabled={!canEdit} onChange={(event) => setName(event.target.value)}
              className="w-full max-w-sm rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] outline-none focus:border-accent disabled:opacity-60" />
            <button type="button" disabled={!canEdit || busy || name.trim().length < 2}
              onClick={() => void save({ name }, 'Name')}
              className="rounded-lg bg-ink px-3 py-1.5 text-[12px] text-canvas disabled:opacity-40">Save</button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
          <label className="text-[12px] text-ink2 sm:col-span-3">Time zone</label>
          <select value={timezone} disabled={!canEdit} onChange={(event) => { setTimezone(event.target.value); void save({ timezone: event.target.value }, 'Time zone') }}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] outline-none focus:border-accent disabled:opacity-60 sm:col-span-5">
            {(timezones.length ? timezones : [timezone]).map((zone) => <option key={zone} value={zone}>{zone}</option>)}
          </select>
          <p className="text-[11px] text-ink3 sm:col-span-4">“Today” is counted in this zone.</p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <p className="text-[12px] text-ink2 sm:col-span-3">Address</p>
          <p className="text-[12px] tabular text-ink3 sm:col-span-9">/{slug} — fixed, so links people already have keep working.</p>
        </div>

        <div>
          <p className="text-[12px] text-ink2">Notify me about</p>
          <div className="mt-2 space-y-1.5">
            {([
              ['notifyNewLead', 'A new lead arrives', 'The bell, on every enquiry'],
              ['notifyStageChange', 'A lead changes stage', 'Useful on a small team, noisy on a big one'],
              ['notifyPayment', 'A payment is submitted', 'For the person who checks references'],
              ['maskPhones', 'Mask phone numbers in lists', 'Off shows the full number in the list too'],
            ] as [keyof Prefs, string, string][]).map(([key, label, hint]) => (
              <button key={key} type="button" disabled={!canEdit} onClick={() => toggle(key)}
                className="flex w-full items-baseline justify-between gap-3 rounded-lg border border-line px-3 py-2 text-left transition-colors hover:border-ink/30 disabled:opacity-60">
                <span className="text-[12px] text-ink">{label}</span>
                <span className="flex items-center gap-2">
                  <span className="text-[11px] text-ink3">{hint}</span>
                  <span className={`h-4 w-7 rounded-full p-0.5 transition-colors ${prefs[key] ? 'bg-ink' : 'bg-line'}`}>
                    <span className={`block h-3 w-3 rounded-full bg-canvas transition-transform ${prefs[key] ? 'translate-x-3' : ''}`} />
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {note && <p className="mt-3 text-[12px] text-ink2">{note}</p>}
      {!canEdit && <p className="mt-2 text-[12px] text-ink3">Only an owner or admin can change these.</p>}
    </div>
  )
}
