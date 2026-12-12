import type { Metadata } from 'next'
import Link from 'next/link'
import { ForgotForm } from '@/components/reset-forms'

export const metadata: Metadata = { title: 'Reset your password' }

export default function ForgotPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
      <ForgotForm />
      <p className="mt-6 text-[13px] text-ink2"><Link href="/login" className="underline">Back to sign in</Link></p>
    </main>
  )
}
