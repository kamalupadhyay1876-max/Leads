'use client'

import { useState } from 'react'
import Link from 'next/link'

export default function SignupPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [workspace, setWorkspace] = useState('')
  const [slug, setSlug] = useState('')
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)
  const [busy, setBusy] = useState(false)

  const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setSuccess(false)
    try {
      const response = await fetch('/api/business-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, workspace, slug: slug || slugify(workspace) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setMessage(data?.error?.message || 'Signup could not be completed. Please review your details and try again.')
        return
      }
      setSuccess(true)
      setMessage('Verification email sent. Open your inbox and verify your email within 30 minutes.')
    } catch {
      setMessage('Could not reach LEads. Check your internet connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const field = (label: string, value: string, set: (value: string) => void, type = 'text', min?: number, hint?: string) => (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-semibold text-ink2">{label}</span>
      <input required type={type} minLength={min} value={value} onChange={event => set(event.target.value)} className="w-full rounded-xl border border-line bg-white px-3.5 py-3 text-sm outline-none focus:border-accent" />
      {hint && <span className="mt-1.5 block text-[11px] text-ink3">{hint}</span>}
    </label>
  )

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <section className="w-full max-w-[520px]">
        <Link href="/" className="mb-7 inline-flex items-center gap-3 text-ink no-underline">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-lg font-extrabold text-white">L</span>
          <span><span className="block text-lg font-extrabold tracking-[-.06em]">LEads</span><span className="block text-[10px] font-semibold uppercase tracking-[.15em] text-ink3">Business workspace</span></span>
        </Link>
        <div className="surface-card p-6 sm:p-8">
          <p className="muted-label">Get started</p>
          <h1 className="mt-2 text-[28px] font-extrabold tracking-[-.045em]">Create your business workspace</h1>
          <p className="mt-2 text-sm leading-6 text-ink2">Start with your business details. We’ll verify your email before creating the owner account.</p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            {field('Your name', name, setName, 'text', 2)}
            {field('Business email', email, setEmail, 'email')}
            {field('Business name', workspace, value => { setWorkspace(value); setSlug(slugify(value)) }, 'text', 2)}
            {field('Workspace address', slug, setSlug, 'text', 2, 'A short address for your workspace. Use letters, numbers and dashes.')}
            {field('Password', password, setPassword, 'password', 10, 'Use at least 10 characters.')}
            <button disabled={busy} className="w-full rounded-xl bg-accent px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-accent-hover disabled:opacity-50">
              {busy ? 'Sending verification…' : 'Create workspace'}
            </button>
          </form>
          {message && <p role={success ? 'status' : 'alert'} className={`mt-4 rounded-xl px-4 py-3 text-sm leading-6 ${success ? 'notice-success' : 'notice-error'}`}>{message}</p>}
          <p className="mt-6 text-sm text-ink2">Already have an account? <Link className="font-semibold text-accent hover:underline" href="/login">Sign in</Link></p>
        </div>
        <p className="mt-5 text-center text-[11px] leading-5 text-ink3">By creating a workspace, you agree to our <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.</p>
      </section>
    </main>
  )
}
