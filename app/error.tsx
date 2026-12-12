'use client'

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <h1 className="text-[22px] font-medium tracking-tight">Something broke on this page</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink2">
        The error has been logged server-side. Nothing you typed was lost if you had already saved it.
      </p>
      <div className="mt-5 flex gap-3">
        <button type="button" onClick={reset} className="rounded-xl bg-accent px-4 py-2.5 text-[14px] text-white">Try again</button>
        <a href="/app" className="rounded-xl border border-line px-4 py-2.5 text-[14px]">Back to the inbox</a>
      </div>
    </main>
  )
}
