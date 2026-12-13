'use client'

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="auth-page-glow flex min-h-screen items-center justify-center px-5 py-12">
      <section className="surface-card w-full max-w-lg p-7 sm:p-9">
        <p className="muted-label">Something went wrong</p>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight">This page couldn’t load.</h1>
        <p className="mt-3 text-sm leading-6 text-ink2">Try again. If the issue continues, check the service health page or contact the workspace administrator.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white">Try again</button>
          <a href="/workspace" className="rounded-xl border border-line px-4 py-3 text-sm font-semibold text-ink">Back to inbox</a>
        </div>
      </section>
    </main>
  )
}
