'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'

export default function JoinPage() {
  const params = useParams<{ token: string }>()
  const router = useRouter()
  const [state, setState] = useState<'working' | 'done' | 'error'>('working')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const token = typeof params.token === 'string' ? params.token : ''
    fetch('/api/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (response) => {
        const data = await response.json().catch(() => null)
        if (response.status === 401) { setState('error'); setMessage('Sign in with the invited email address first, then open this link again.'); return }
        if (!response.ok) { setState('error'); setMessage(data?.error?.message ?? 'That invite did not work.'); return }
        setState('done'); setTimeout(() => router.push('/workspace'), 1200)
      })
      .catch(() => { setState('error'); setMessage('Network hiccup.') })
  }, [params.token, router])

  return (
    <main className="auth-page-glow flex min-h-screen w-full flex-col items-center justify-center px-5 py-12"><section className="surface-card w-full max-w-md p-7">
      <h1 className="text-[22px] font-medium tracking-tight">{state === 'done' ? 'You are in' : state === 'error' ? 'That link did not work' : 'Joining…'}</h1>
      {message && <p className="mt-3 text-[14px] leading-relaxed text-ink2">{message}</p>}
      {state === 'done' && <p className="mt-3 text-[14px] text-ink2">Opening the workspace…</p>}
      {state === 'error' && (
        <p className="mt-4 text-[13px]">
          <Link href="/login" className="underline">Sign in</Link> · <Link href="/" className="underline">Home</Link>
        </p>
      )}
    </section></main>
  )
}
