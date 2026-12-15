'use client'

import { useCallback, useEffect, useState } from 'react'
import type { BotTemplate } from '@/lib/bot-templates'

type Bot = { id: string; channel: string; template: string; status: string; last_error: string | null }

/**
 * Paste your own Meta credentials, pick a template, and the bot comes up on the hosted server.
 * The status is the only thing to watch: needs_credentials → ready.
 */
export function BotsPanel() {
  const [templates, setTemplates] = useState<BotTemplate[]>([])
  const [bots, setBots] = useState<Bot[]>([])
  const [allowance, setAllowance] = useState(0)
  const [channel, setChannel] = useState<'whatsapp' | 'instagram'>('whatsapp')
  const [chosen, setChosen] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/bots', { cache: 'no-store' })
      if (response.status === 401) { window.location.href = '/login'; return }
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error?.message ?? 'Could not load bot templates.')
      setTemplates(body?.templates ?? [])
      setBots(body?.bots ?? [])
      setAllowance(body?.allowance ?? 0)
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Could not load bot templates.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  const provision = async () => {
    setBusy(true); setNote('')
    const response = await fetch('/api/bots', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel, template: chosen }) })
    const body = await response.json().catch(() => null)
    setBusy(false)
    setNote(response.ok ? body?.note ?? 'Saved.' : body?.error?.message ?? 'Could not set that up.')
    void load()
  }

  const visible = templates.filter((template) => template.channel === channel)

  return (
    <div className="mx-auto w-full max-w-[1000px] px-5 py-12 sm:px-8">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Bots</p>
      <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.6rem)] leading-tight tracking-[-0.02em]">Answer on WhatsApp and Instagram</h1>
      <p className="mt-2 max-w-[46rem] text-[14px] leading-relaxed text-ink2">
        Pick the template closest to your business, paste your Meta credentials under Settings, and the bot runs on our server. Every reply is written to your inbox as a lead.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {(['whatsapp', 'instagram'] as const).map((item) => (
          <button key={item} type="button" onClick={() => { setChannel(item); setChosen('') }}
            className={`rounded-full border px-4 py-2 text-[13px] capitalize transition-colors ${channel === item ? 'border-ink bg-ink text-canvas' : 'border-line text-ink2 hover:border-ink/40'}`}>
            {item}
          </button>
        ))}
        <span className="text-[12px] text-ink3">Your plan covers {allowance} bot{allowance === 1 ? '' : 's'}</span>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {loading && <p className="col-span-full py-5 text-[13px] text-ink3">Loading bot templates…</p>}
        {!loading && visible.length === 0 && <p className="col-span-full py-5 text-[13px] text-ink3">No templates are available for this channel right now. Refresh the page or contact support.</p>}
        {visible.map((template) => (
          <button key={template.id} type="button" onClick={() => setChosen(template.id)}
            className={`rounded-xl border p-4 text-left transition-colors ${chosen === template.id ? 'border-ink' : 'border-line hover:border-ink/40'}`}>
            <p className="text-[13px] text-ink">{template.name}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink2">{template.greeting}</p>
            <p className="mt-2 text-[11px] text-ink3">Collects: {template.collects.join(' · ')}</p>
            <p className="mt-1 text-[11px] text-ink3">{template.handsOff}</p>
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" disabled={!chosen || busy || allowance === 0} onClick={() => void provision()}
          className="rounded-xl bg-ink px-5 py-2.5 text-[13px] text-canvas disabled:opacity-40">
          {busy ? 'Setting up…' : 'Set up this bot'}
        </button>
        {allowance === 0 && <span className="text-[12px] text-ink3">Templates can be reviewed during trial; bot activation requires a paid plan. <a href="/billing" className="underline underline-offset-4">View plans</a>.</span>}
      </div>
      {note && <p className="mt-4 rounded-lg border border-line bg-surface px-3 py-2 text-[12px] text-ink2">{note}</p>}

      {bots.length > 0 && (
        <div className="mt-10">
          <h2 className="text-[15px] font-medium text-ink">Your bots</h2>
          <div className="mt-2 divide-y divide-line border-t border-line">
            {bots.map((bot) => (
              <div key={bot.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-[13px]">
                <span className="capitalize text-ink">{bot.channel}</span>
                <span className="text-ink2">{bot.template}</span>
                <span className={bot.status === 'ready' ? 'text-[#1B4D3E]' : bot.status === 'needs_credentials' ? 'text-danger' : 'text-ink3'}>
                  {bot.status.replace('_', ' ')}
                </span>
                {bot.last_error && <span className="w-full text-[11px] text-ink3">{bot.last_error}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
