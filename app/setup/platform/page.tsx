'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

type Status = 'checking' | 'available' | 'closed' | 'error'

export default function PlatformSetupPage() {
  const router = useRouter()
  const [status, setStatus] = useState<Status>('checking')
  const [form, setForm] = useState({ name: '', email: '', password: '', bootstrapCode: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch('/api/platform/setup', { cache: 'no-store' })
      .then(async response => {
        const data = await response.json().catch(() => ({}))
        setStatus(response.ok && data.available ? 'available' : response.ok ? 'closed' : 'error')
      })
      .catch(() => setStatus('error'))
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/platform/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 409 && data?.error?.code === 'bootstrap_closed') setStatus('closed')
        setMessage(data?.error?.message || 'Platform setup could not be completed.')
        return
      }
      router.replace(data.redirectTo || '/platform')
      router.refresh()
    } catch {
      setMessage('Could not reach LEads. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f2ec] px-4 py-10">
      <section className="w-full max-w-[480px]">
        <Link href="/" className="mb-7 inline-flex items-center gap-3 text-[#201e19] no-underline">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#211f1a] text-lg font-extrabold text-[#d8c49a]">L</span>
          <span><span className="block text-lg font-bold tracking-tight">LEads</span><span className="block text-[10px] font-semibold uppercase tracking-[.15em] text-[#91897d]">Platform owner setup</span></span>
        </Link>
        <div className="rounded-xl border border-[#e8e1d5] bg-[#fffefa] p-6 shadow-[0_12px_40px_rgba(32,28,20,.06)] sm:p-8">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">One-time setup</p>
          <h1 className="mt-2 text-[27px] font-bold tracking-[-.04em] text-[#201e19]">Create the platform owner account</h1>
          <p className="mt-2 text-sm leading-6 text-[#625d53]">This account manages the LEads platform itself. It is separate from customer business workspaces and does not create a workspace.</p>

          {status === 'checking' && <p className="mt-6 text-sm text-[#91897d]">Checking setup availability…</p>}
          {status === 'closed' && <div className="mt-6 rounded-lg border border-[#e8e1d5] bg-[#f8f5ef] p-4"><p className="text-sm font-semibold text-[#201e19]">Platform setup is already complete.</p><p className="mt-1 text-xs leading-5 text-[#625d53]">The one-time first-owner setup is closed. Sign in with an existing platform account.</p><Link href="/login" className="mt-3 inline-flex text-sm font-semibold text-[#665333] underline">Go to sign in</Link></div>}
          {status === 'error' && <p role="alert" className="mt-6 rounded-lg border border-[#edd1cb] bg-[#fff4f1] p-3 text-sm text-[#9c3428]">Could not check setup status. Refresh the page or try again.</p>}
          {status === 'available' && <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-[#625d53]">Your name<input required minLength={2} maxLength={80} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} autoComplete="name" className="mt-1.5 w-full rounded-lg border border-[#d8cfbf] bg-white px-3 py-3 text-sm text-[#201e19]" /></label>
            <label className="block text-xs font-semibold text-[#625d53]">Platform admin email<input required type="email" maxLength={254} value={form.email} onChange={e=>setForm({...form,email:e.target.value})} autoComplete="email" className="mt-1.5 w-full rounded-lg border border-[#d8cfbf] bg-white px-3 py-3 text-sm text-[#201e19]" /></label>
            <label className="block text-xs font-semibold text-[#625d53]">Password<input required type="password" minLength={12} maxLength={128} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} autoComplete="new-password" className="mt-1.5 w-full rounded-lg border border-[#d8cfbf] bg-white px-3 py-3 text-sm text-[#201e19]" /><span className="mt-1 block text-[11px] font-normal text-[#91897d]">At least 12 characters. Use a unique password.</span></label>
            <label className="block text-xs font-semibold text-[#625d53]">One-time setup code<input required type="password" maxLength={256} value={form.bootstrapCode} onChange={e=>setForm({...form,bootstrapCode:e.target.value})} autoComplete="off" className="mt-1.5 w-full rounded-lg border border-[#d8cfbf] bg-white px-3 py-3 text-sm text-[#201e19]" /><span className="mt-1 block text-[11px] font-normal text-[#91897d]">Enter the private BOOTSTRAP_TOKEN from Railway Variables. Never share it in chat.</span></label>
            {message && <p role="alert" className="rounded-lg border border-[#edd1cb] bg-[#fff4f1] p-3 text-sm text-[#9c3428]">{message}</p>}
            <button disabled={busy} className="w-full rounded-lg bg-[#211f1a] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#403a2e] disabled:opacity-50">{busy ? 'Creating secure account…' : 'Create Super Admin account'}</button>
          </form>}
          <p className="mt-6 border-t border-[#e8e1d5] pt-4 text-xs leading-5 text-[#91897d]">This setup can be completed only once. Additional platform operators must be invited from the platform console.</p>
        </div>
        <p className="mt-5 text-center text-[11px] text-[#91897d]">Already have a workspace account? <Link href="/setup/platform/claim" className="font-semibold text-[#665333] underline">Use the existing-owner claim flow</Link>.</p>
      </section>
    </main>
  )
}
