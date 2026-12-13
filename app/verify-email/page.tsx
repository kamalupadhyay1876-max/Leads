'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function VerifyEmailPage() {
  const [message, setMessage] = useState('Verifying your email…')
  const [state, setState] = useState<'working' | 'success' | 'error'>('working')

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('token')
    if (!token) { setState('error'); setMessage('This verification link is incomplete. Request a new verification email.'); return }
    fetch('/api/email-verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }).then(async response => {
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data?.error?.message || 'Verification failed. The link may have expired.')
      setState('success')
      setMessage('Email verified. Opening your workspace…')
      window.location.replace('/workspace')
    }).catch(error => {
      setState('error')
      setMessage(error instanceof Error ? error.message : 'Could not verify your email. Please try again.')
    })
  }, [])

  return (
    <main className="auth-page-glow flex min-h-screen items-center justify-center px-5 py-12">
      <section className="surface-card w-full max-w-lg p-7 sm:p-9">
        <p className="muted-label">LEads · Account security</p>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight">Email verification</h1>
        <div className={`mt-5 rounded-xl px-4 py-3 text-sm leading-6 ${state === 'success' ? 'notice-success' : state === 'error' ? 'notice-error' : 'bg-surface2 text-ink2'}`} role="status">{message}</div>
        <Link href="/login" className="mt-6 inline-flex text-sm font-semibold text-accent hover:underline">Go to sign in</Link>
      </section>
    </main>
  )
}
