'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export function ForgotForm() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [operator, setOperator] = useState('')
  const [busy, setBusy] = useState(false)

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true); setMessage(''); setOperator('')
        const response = await fetch('/api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'request', email }) })
        const data = await response.json().catch(() => null)
        setBusy(false)
        if (!response.ok) { setMessage(data?.error?.message ?? 'That did not work.'); return }
        setMessage(data.note ?? 'If that address has an account, a reset link is on its way.')
        if (data.operatorNote) setOperator(data.operatorNote)
      }}
    >
      <h1 className="text-[22px] font-medium tracking-tight">Reset your password</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink2">We will email a link that works once and expires in 30 minutes.</p>
      <label htmlFor="email" className="mt-6 block text-[13px] text-ink2">Email</label>
      <input id="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email"
        className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none focus:border-accent" />
      <button type="submit" disabled={busy} className="mt-4 w-full rounded-xl bg-accent px-5 py-3 text-[15px] text-white disabled:opacity-50">
        {busy ? 'Sending…' : 'Send the link'}
      </button>
      {message && <p className="mt-4 text-[13px] leading-relaxed text-ink2">{message}</p>}
      {operator && (
        <div className="mt-3 rounded-xl bg-accentSoft px-3 py-2">
          <p className="text-[11px] text-ink3">No mail transport is configured on this server, so here is the link for the operator:</p>
          <p className="mt-1 break-all font-mono text-[11px] text-ink">{operator.replace('No mail transport configured. Link: ', '')}</p>
        </div>
      )}
    </form>
  )
}

export function ResetForm({ token }: { token: string }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  if (done) {
    return (
      <div>
        <h1 className="text-[22px] font-medium tracking-tight">Password changed</h1>
        <p className="mt-2 text-[14px] leading-relaxed text-ink2">Every other session was signed out. You are signed in here.</p>
        <Link href="/app" className="mt-5 inline-block rounded-xl bg-accent px-5 py-3 text-[15px] text-white">Open the workspace</Link>
      </div>
    )
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true); setMessage('')
        const response = await fetch('/api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'complete', token, password }) })
        const data = await response.json().catch(() => null)
        setBusy(false)
        if (!response.ok) { setMessage(data?.error?.fields?.password ?? data?.error?.message ?? 'That did not work.'); return }
        setDone(true); router.refresh()
      }}
    >
      <h1 className="text-[22px] font-medium tracking-tight">Choose a new password</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink2">At least 10 characters. Changing it signs out every other device.</p>
      <label htmlFor="password" className="mt-6 block text-[13px] text-ink2">New password</label>
      <input id="password" type="password" required minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password"
        className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none focus:border-accent" />
      <button type="submit" disabled={busy} className="mt-4 w-full rounded-xl bg-accent px-5 py-3 text-[15px] text-white disabled:opacity-50">
        {busy ? 'Saving…' : 'Set the password'}
      </button>
      {message && <p className="mt-4 text-[13px] text-danger">{message}</p>}
    </form>
  )
}
