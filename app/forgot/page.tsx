import type { Metadata } from 'next'
import Link from 'next/link'
import { ForgotForm } from '@/components/reset-forms'
import { canSend } from '@/lib/mailer'

export const metadata: Metadata = { title: 'Reset your password', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default function ForgotPage() {
  if (!canSend()) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
        <p className="text-[13px] font-medium uppercase tracking-wide text-ink3">LEads pilot</p>
        <h1 className="mt-3 text-[26px] font-medium tracking-tight">Password reset is paused</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-ink2">Email delivery is not configured on this server, so reset links cannot be sent yet.</p>
        <Link href="/login" className="mt-6 text-[13px] underline">Back to sign in</Link>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <ForgotForm />
      <p className="mt-6 text-[13px] text-ink2"><Link href="/login" className="underline">Back to sign in</Link></p>
    </main>
  )
}
