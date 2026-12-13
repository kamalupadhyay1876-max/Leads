import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="auth-page-glow flex min-h-screen items-center justify-center px-5 py-12">
      <section className="surface-card w-full max-w-lg p-7 sm:p-9">
        <p className="muted-label">Error · 404</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight">We can’t find that page.</h1>
        <p className="mt-3 text-sm leading-6 text-ink2">The link may be outdated, or the lead or connector may have been removed.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/workspace" className="rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white">Open inbox</Link>
          <Link href="/" className="rounded-xl border border-line px-4 py-3 text-sm font-semibold text-ink">Go to home</Link>
          <Link href="/help" className="rounded-xl px-4 py-3 text-sm font-semibold text-accent">Help centre</Link>
        </div>
      </section>
    </main>
  )
}
