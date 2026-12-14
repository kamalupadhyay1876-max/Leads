'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter()
  const [form, setForm] = useState({ name: '', email: '', password: '', workspace: '', slug: '', code: '', recoveryCode: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsCode, setNeedsCode] = useState(false)
  const [useRecovery, setUseRecovery] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)

  const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setErrors({}); setMessage(''); setBusy(true)
    const payload = mode === 'signup'
      ? { action: 'signup', name: form.name, email: form.email, password: form.password, workspace: form.workspace || form.name, slug: form.slug || slugify(form.workspace || form.name), acceptedTerms }
      : { action: 'login', email: form.email, password: form.password, ...(form.code ? { code: form.code } : {}), ...(form.recoveryCode ? { recoveryCode: form.recoveryCode } : {}) }
    const response = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    const data = await response.json().catch(() => ({}))
    setBusy(false)
    if (!response.ok) {
      setErrors(data?.error?.fields ?? {})
      setMessage(data?.error?.message ?? 'That did not work.')
      // the server says it needs a second factor; ask for one instead of failing silently
      if (data?.error?.code === 'mfa_required') setNeedsCode(true)
      return
    }
    router.push('/app'); router.refresh()
  }

  return (
    <form onSubmit={submit} className="w-full max-w-sm" noValidate>
      <h1 className="text-[26px] font-medium tracking-tight">{mode === 'signup' ? 'Create a workspace' : 'Sign in'}</h1>
      <p className="mt-2 text-[14px] text-ink2">{mode === 'signup' ? 'One workspace per business. You can invite people later.' : 'Your leads are where you left them.'}</p>
      <div className="mt-7 space-y-4">
        {mode === 'signup' && (
          <>
            <Field label="Your name" value={form.name} onChange={(value) => setForm({ ...form, name: value })} error={errors.name} autoComplete="name" />
            <Field label="Business name" value={form.workspace} onChange={(value) => setForm({ ...form, workspace: value, slug: slugify(value) })} error={errors.workspace} placeholder="Sharma Interiors" />
            <Field label="Workspace address" value={form.slug} onChange={(value) => setForm({ ...form, slug: slugify(value) })} error={errors.slug} placeholder="sharma-interiors" hint="Lowercase letters, numbers and dashes" />
          </>
        )}
        <Field label="Account email" type="email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} error={errors.email} autoComplete="email" />
        <Field label="Password" type="password" value={form.password} onChange={(value) => setForm({ ...form, password: value })} error={errors.password} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} hint={mode === 'signup' ? 'At least 10 characters' : undefined} />

        {mode === 'login' && needsCode && !useRecovery && (
          <Field label="Authenticator code" value={form.code} onChange={(value) => setForm({ ...form, code: value.replace(/\D/g, '').slice(0, 6) })}
            inputMode="numeric" autoComplete="one-time-code" hint="Six digits from your authenticator app" />
        )}
        {mode === 'login' && needsCode && useRecovery && (
          <Field label="Recovery code" value={form.recoveryCode} onChange={(value) => setForm({ ...form, recoveryCode: value.toUpperCase() })}
            hint="One of the codes you saved when you turned two-factor on" />
        )}
      </div>
      {mode === 'login' && needsCode && (
        <button type="button" onClick={() => setUseRecovery(!useRecovery)} className="mt-3 text-[13px] text-ink2 underline decoration-line underline-offset-4">
          {useRecovery ? 'Use the authenticator app instead' : 'Lost your phone? Use a recovery code'}
        </button>
      )}
      {message && <p className="mt-4 text-[13px] text-danger">{message}</p>}
      {mode === 'signup' && <label className="mt-5 flex items-start gap-2 text-[12px] leading-relaxed text-ink2">
        <input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} required className="mt-0.5 accent-[var(--accent)]" />
        <span>I agree to the <Link href="/terms" target="_blank" className="underline">Terms of Service</Link> and acknowledge the <Link href="/privacy" target="_blank" className="underline">Privacy Policy</Link>.</span>
      </label>}
      <button type="submit" disabled={busy || (mode === 'signup' && !acceptedTerms)} className="mt-6 w-full rounded-xl bg-accent px-5 py-3 text-[15px] text-white disabled:opacity-50">
        {busy ? 'Working…' : mode === 'signup' ? 'Create workspace' : 'Sign in'}
      </button>
      <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink2">
        {mode === 'signup'
          ? <>Already have one? <Link href="/login" className="underline">Sign in</Link></>
          : <Link href="/signup" className="underline">Create a workspace</Link>}
      </p>
    </form>
  )
}

function Field({ label, value, onChange, error, type = 'text', placeholder, hint, autoComplete, inputMode }: {
  label: string; value: string; onChange: (value: string) => void; error?: string
  type?: string; placeholder?: string; hint?: string; autoComplete?: string
  inputMode?: 'text' | 'numeric' | 'tel' | 'email'
}) {
  const id = label.toLowerCase().replace(/\s+/g, '-')
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] text-ink2">{label}</label>
      <input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete={autoComplete} aria-invalid={Boolean(error)}
        className={`w-full rounded-xl border bg-surface px-3.5 py-2.5 text-[15px] outline-none ${error ? 'border-danger' : 'border-line focus:border-accent'}`} />
      {hint && !error && <p className="mt-1 text-[12px] text-ink3">{hint}</p>}
      {error && <p className="mt-1 text-[12px] text-danger">{error}</p>}
    </div>
  )
}
