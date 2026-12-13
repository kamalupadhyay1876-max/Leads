import type { Metadata } from 'next'
import Link from 'next/link'
import { ForgotForm } from '@/components/reset-forms'

export const metadata: Metadata = { title: 'Reset your password' }

export default function ForgotPage() {
  return (
    <main className="auth-page-glow flex min-h-screen w-full flex-col items-center justify-center px-5 py-12">
      <ForgotForm />
      <p className="mt-6 text-[13px] text-ink2"><Link href="/login" className="underline">Back to sign in</Link></p>
    </main>
  )
}
