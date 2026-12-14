'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

/** One request, one outcome, and a way onward either way. */
export function Verify({ token }: { token: string }) {
  const [state, setState] = useState<'checking' | 'ok' | 'bad'>('checking')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!token) { setState('bad'); setMessage('That link is missing its token.'); return }
    let cancelled = false
    fetch(`/api/verify?token=${encodeURIComponent(token)}`, { method: 'POST' })
      .then(async (response) => {
        const body = await response.json().catch(() => null)
        if (cancelled) return
        if (response.ok) { setState('ok'); return }
        setState('bad')
        setMessage(body?.error?.message ?? 'That link has expired or has already been used.')
      })
      .catch(() => { if (!cancelled) { setState('bad'); setMessage('Network hiccup. Try the link again.') } })
    return () => { cancelled = true }
  }, [token])

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-[560px] flex-col justify-center px-5 py-16">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Email</p>
      <h1 className="mt-2 text-[clamp(1.7rem,3.6vw,2.4rem)] leading-tight tracking-[-0.02em]">
        {state === 'checking' ? 'Checking that link' : state === 'ok' ? 'Address confirmed' : 'That link did not work'}
      </h1>
      <p className="mt-3 text-[14px] leading-relaxed text-ink2">
        {state === 'checking' && 'One moment.'}
        {state === 'ok' && 'You can now invite your team, connect a source and take a payment on this workspace.'}
        {state === 'bad' && message}
      </p>
      <div className="mt-6 flex flex-wrap gap-4 text-[13px]">
        <Link href="/app" className="rounded-full bg-ink px-5 py-2.5 text-canvas">Open the workspace</Link>
        <Link href="/help" className="text-ink underline decoration-line underline-offset-4">Need help?</Link>
      </div>
    </main>
  )
}
