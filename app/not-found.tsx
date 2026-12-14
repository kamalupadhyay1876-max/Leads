import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <p className="text-[13px] text-ink3">404</p>
      <h1 className="mt-1 text-[22px] font-medium tracking-tight">That page does not exist</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink2">If you followed a link to a lead or a connector, it may have been deleted.</p>
      <p className="mt-5 text-[13px]"><Link href="/app" className="underline">Inbox</Link> · <Link href="/" className="underline">Home</Link> · <Link href="/help" className="underline">Getting started</Link></p>
    </main>
  )
}
