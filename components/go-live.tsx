'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type Step = { key: string; title: string; body: string; done: boolean; href?: string; cta?: string }

/**
 * The whole path from "I signed up" to "a message arrives and becomes a lead", as one checklist that
 * reads its own state. Every step says what is still missing rather than just going green.
 */
export function GoLive({ workspace, callbackPath }: { workspace: string; callbackPath: string }) {
  const [bots, setBots] = useState<{ channel: string; status: string; last_error: string | null }[]>([])
  const [creds, setCreds] = useState<{ key: string; source: string }[]>([])
  const [health, setHealth] = useState<{ database?: string; mail?: string } | null>(null)
  const [allowance, setAllowance] = useState(0)

  const load = useCallback(async () => {
    const [botRes, credRes, healthRes] = await Promise.all([
      fetch('/api/bots', { cache: 'no-store' }).then((r) => r.json().catch(() => null)),
      fetch('/api/settings', { cache: 'no-store' }).then((r) => r.json().catch(() => null)),
      fetch('/api/health', { cache: 'no-store' }).then((r) => r.json().catch(() => null)),
    ])
    setBots(botRes?.bots ?? [])
    setAllowance(botRes?.allowance ?? 0)
    setCreds(credRes?.items ?? [])
    setHealth(healthRes)
  }, [])

  useEffect(() => { void load() }, [load])

  const has = (key: string) => creds.some((item) => item.key === key && item.source !== 'missing')
  const liveBot = bots.find((bot) => bot.status === 'live')
  const anyBot = bots[0]

  const steps: Step[] = [
    { key: 'account', title: 'Workspace created', body: `${workspace} exists and you are signed in.`, done: true },
    {
      key: 'email', title: 'Address confirmed', body: 'Needed before you can invite anyone or take a payment.',
      done: false, href: '/verify', cta: 'Check the link in your mail',
    },
    {
      key: 'creds', title: 'Meta credentials in place',
      body: has('META_APP_ID') && has('META_APP_SECRET')
        ? 'App id and secret are stored and encrypted.'
        : 'Paste your own Meta app id and secret. They are encrypted per workspace and never shown again.',
      done: has('META_APP_ID') && has('META_APP_SECRET'), href: '/app/settings', cta: 'Add credentials',
    },
    {
      key: 'template', title: 'A bot template chosen',
      body: allowance === 0
        ? 'The trial does not include a bot. Starter includes one channel.'
        : anyBot ? `Template set for ${anyBot.channel}.` : 'Pick the template closest to your trade.',
      done: Boolean(anyBot), href: '/bots', cta: allowance === 0 ? 'See plans' : 'Choose a template',
    },
    {
      key: 'live', title: 'Webhook subscribed and live',
      body: liveBot
        ? 'Meta is sending this channel to your workspace. Send a message from the business number and it appears in the inbox.'
        : anyBot?.last_error ?? 'Run the setup once more; this is where Meta is told where to send messages.',
      done: Boolean(liveBot), href: '/bots', cta: 'Finish setup',
    },
    {
      key: 'inbox', title: 'First lead in the inbox',
      body: 'The bot writes every conversation into your inbox as a lead, with the phone number attached.',
      done: false, href: '/app', cta: 'Open the inbox',
    },
  ]

  const doneCount = steps.filter((step) => step.done).length

  return (
    <div className="mx-auto w-full max-w-[820px] px-5 py-12 sm:px-8">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Go live</p>
      <h1 className="mt-2 text-[clamp(1.8rem,3.6vw,2.6rem)] leading-tight tracking-[-0.02em]">
        {doneCount === steps.length ? 'You are live' : `${doneCount} of ${steps.length} done`}
      </h1>
      <p className="mt-2 max-w-[46rem] text-[14px] leading-relaxed text-ink2">
        Six steps, in order. Nothing here needs a developer, and nothing is hidden behind a support ticket.
      </p>

      <div className="mt-8 h-px w-full bg-line">
        <div className="h-px bg-ink transition-all duration-500" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>

      <ol className="mt-6 border-t border-line">
        {steps.map((step, index) => (
          <li key={step.key} className="grid grid-cols-1 gap-x-6 gap-y-2 border-b border-line py-5 sm:grid-cols-12">
            <div className="flex items-baseline gap-3 sm:col-span-7">
              <span className={`text-[12px] tabular ${step.done ? 'text-[#1B4D3E]' : 'text-ink3'}`}>{step.done ? 'done' : String(index + 1).padStart(2, '0')}</span>
              <div>
                <p className="text-[14px] text-ink">{step.title}</p>
                <p className="mt-1 max-w-[34rem] text-[12px] leading-relaxed text-ink2">{step.body}</p>
              </div>
            </div>
            <div className="sm:col-span-5 sm:justify-self-end sm:self-center">
              {step.href && !step.done && (
                <Link href={step.href} className="text-[12px] text-ink underline decoration-line underline-offset-4">{step.cta}</Link>
              )}
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-8 rounded-xl border border-line bg-surface p-4">
        <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Your webhook address</p>
        <p className="mt-2 break-all rounded-lg bg-canvas px-3 py-2 text-[12px] tabular text-ink">{callbackPath}</p>
        <p className="mt-2 text-[12px] leading-relaxed text-ink2">
          Setup fills this in for you when you run it. If Meta asks for it by hand, this is the exact path on your own domain.
        </p>
      </div>

      {health?.database !== 'postgres' && (
        <p className="mt-4 rounded-lg border border-line px-3 py-2 text-[12px] text-danger">
          The database is not connected yet, so none of this can save. Set DATABASE_URL first.
        </p>
      )}
    </div>
  )
}
