import Link from 'next/link'
import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth-form'
import { registrationLocked } from '@/lib/settings'

export const metadata: Metadata = { title: 'Create a workspace', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function SignupPage() {
  const locked = await registrationLocked().catch(() => false)

  if (locked) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-6 py-16 lg:px-10">
        <section className="w-full max-w-[28rem] rounded-2xl border border-line p-8">
          <p className="text-[13px] font-medium uppercase tracking-wide text-ink3">LEads</p>
          <h1 className="mt-3 text-[28px] font-medium tracking-tight">Signups are paused</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink2">New workspace registration is currently closed by the platform owner.</p>
          <Link href="/login" className="mt-6 inline-flex rounded-xl border border-line px-5 py-3 text-[15px] text-ink">I have an account</Link>
        </section>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-6 py-16 lg:px-10">
      <AuthForm mode="signup" />
    </main>
  )
}
