'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter()
  const [form, setForm] = useState({ name: '', email: '', password: '', workspace: '', slug: '', setupCode: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setErrors({})
    setMessage('')
    setBusy(true)
    const payload = mode === 'signup'
      ? { action: 'signup', setupCode: form.setupCode, name: form.name, email: form.email, password: form.password, workspace: form.workspace || form.name, slug: form.slug || slugify(form.workspace || form.name) }
      : { action: 'login', email: form.email, password: form.password }
    try {
      const response = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) { setErrors(data?.error?.fields ?? {}); setMessage(data?.error?.message ?? 'That did not work. Please check your details and try again.'); return }
      const requestedNext = new URLSearchParams(window.location.search).get('next')
      const safeNext = requestedNext && requestedNext.startsWith('/') && !requestedNext.startsWith('//') ? requestedNext : null
      router.push(safeNext ?? data.redirectTo ?? '/workspace')
      router.refresh()
    } catch {
      setMessage('Could not reach LEads. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto w-full max-w-[470px]">
      <Link href="/" className="mb-7 inline-flex items-center gap-3 text-ink no-underline">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-lg font-extrabold text-white">L</span>
        <span><span className="block text-lg font-extrabold tracking-[-.06em]">LEads</span><span className="block text-[10px] font-semibold uppercase tracking-[.15em] text-ink3">Business workspace</span></span>
      </Link>
      <form onSubmit={submit} className="surface-card p-6 sm:p-8" noValidate>
        <div className="mb-7">
          <p className="muted-label">{mode === 'signup' ? 'Secure first-time setup' : 'Welcome back'}</p>
          <h1 className="mt-2 text-[27px] font-extrabold tracking-[-.045em]">{mode === 'signup' ? 'Create your admin account' : 'Sign in to LEads'}</h1>
          <p className="mt-2 text-sm leading-6 text-ink2">{mode === 'signup' ? 'This private setup creates the initial owner account for this instance.' : 'Pick up where you left off. Your workspace is waiting.'}</p>
        </div>
        <div className="space-y-4">
          {mode === 'signup' && (
            <>
              <Field label="Private setup code" type="password" value={form.setupCode} onChange={(value) => setForm({ ...form, setupCode: value })} error={errors.setupCode} autoComplete="off" hint="One-time code provided by the instance owner" />
              <Field label="Your name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} error={errors.name} autoComplete="name" />
              <Field label="Business name" value={form.workspace} onChange={(value) => setForm({ ...form, workspace: value, slug: slugify(value) })} error={errors.workspace} placeholder="Your business name" />
              <Field label="Workspace address" value={form.slug} onChange={(value) => setForm({ ...form, slug: slugify(value) })} error={errors.slug} placeholder="your-business" hint="Lowercase letters, numbers and dashes" />
            </>
          )}
          <Field label="Email address" type="email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} error={errors.email} autoComplete="email" placeholder="you@business.com" />
          <Field label="Password" type="password" value={form.password} onChange={(value) => setForm({ ...form, password: value })} error={errors.password} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} hint={mode === 'signup' ? 'At least 10 characters' : undefined} />
        </div>
        {message && <p role="alert" className="notice-error mt-5 rounded-xl px-3.5 py-3 text-[13px] leading-5">{message}</p>}
        <button type="submit" disabled={busy} className="mt-6 w-full rounded-xl bg-accent px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-accent-hover disabled:opacity-50">
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create admin account' : 'Sign in to workspace'}
        </button>
        <p className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink2">
          {mode === 'signup'
            ? <>Already set up? <Link href="/login" className="font-semibold text-accent hover:underline">Sign in</Link></>
            : <><Link href="/forgot" className="font-semibold text-accent hover:underline">Forgot password?</Link><Link href="/setup/platform" className="font-semibold text-accent hover:underline">First-time platform setup</Link></>}
        </p>
      </form>
      <p className="mt-5 text-center text-[11px] leading-5 text-ink3">Your account credentials are sent securely over HTTPS. Never share your password or setup code.</p>
    </section>
  )
}

function Field({ label, value, onChange, error, type = 'text', placeholder, hint, autoComplete }: {
  label: string; value: string; onChange: (value: string) => void; error?: string
  type?: string; placeholder?: string; hint?: string; autoComplete?: string
}) {
  const id = label.toLowerCase().replace(/\s+/g, '-')
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[12px] font-semibold text-ink2">{label}</label>
      <input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete={autoComplete} aria-invalid={Boolean(error)}
        className={`w-full rounded-xl border bg-white px-3.5 py-3 text-sm outline-none transition ${error ? 'border-danger' : 'border-line focus:border-accent'}`} />
      {hint && !error && <p className="mt-1.5 text-[11px] text-ink3">{hint}</p>}
      {error && <p className="mt-1.5 text-[11px] text-danger">{error}</p>}
    </div>
  )
}
