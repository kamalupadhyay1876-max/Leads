'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export default function ExistingOwnerClaimPage() {
  const router = useRouter()
  const [identity, setIdentity] = useState<'checking'|'ready'|'signed_out'|'no_workspace'>('checking')
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch('/api/auth', { cache: 'no-store' }).then(async r => {
      if (!r.ok) { setIdentity('signed_out'); return }
      const d = await r.json().catch(() => ({}))
      setIdentity(d?.workspace ? 'ready' : 'no_workspace')
    }).catch(() => setIdentity('signed_out'))
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const r = await fetch('/api/platform/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bootstrapCode: code }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setMessage(d?.error?.message || 'Could not claim platform access.'); return }
      router.replace('/platform')
      router.refresh()
    } catch {
      setMessage('Could not reach LEads. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f2ec] px-4 py-10">
      <section className="w-full max-w-[460px] rounded-xl border border-[#e8e1d5] bg-[#fffefa] p-6 shadow-[0_12px_40px_rgba(32,28,20,.06)] sm:p-8">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#806a43]">Existing instance migration</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#201e19]">Claim the first Super Admin role</h1>
        <p className="mt-2 text-sm leading-6 text-[#625d53]">Use this only when migrating an existing trusted LEads owner account. The workspace owner role remains separate; this adds a distinct platform role to the same identity.</p>
        {identity === 'checking' && <p className="mt-5 text-sm text-[#91897d]">Checking your sign-in…</p>}
        {identity === 'signed_out' && <p className="mt-5 rounded-lg bg-[#f8f5ef] p-3 text-sm text-[#625d53]">Sign in with the existing owner account first, then return here. <Link href="/login?next=/setup/platform/claim" className="font-semibold underline">Sign in</Link>.</p>}
        {identity === 'no_workspace' && <p className="mt-5 rounded-lg bg-[#f8f5ef] p-3 text-sm text-[#625d53]">This migration path requires an existing workspace owner account. For a platform-only account, use <Link href="/setup/platform" className="font-semibold underline">first-time platform setup</Link>.</p>}
        {identity === 'ready' && <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-xs font-semibold text-[#625d53]">One-time platform setup code<input required type="password" value={code} onChange={e=>setCode(e.target.value)} autoComplete="off" className="mt-1.5 w-full rounded-lg border border-[#d8cfbf] bg-white px-3 py-3 text-sm text-[#201e19]" /></label>
          {message && <p role="alert" className="rounded-lg border border-[#edd1cb] bg-[#fff4f1] p-3 text-sm text-[#9c3428]">{message}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-[#211f1a] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Verifying…' : 'Claim Super Admin access'}</button>
        </form>}
        <p className="mt-6 border-t border-[#e8e1d5] pt-4 text-xs text-[#91897d]">Never paste the setup code into a message or support chat.</p>
      </section>
    </main>
  )
}
