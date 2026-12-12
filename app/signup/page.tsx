import type { Metadata } from 'next'
import { one, hasDb } from '@/lib/db'
import { AuthForm } from '@/components/auth-form'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Private admin setup' }

export default async function SignupPage() {
  let available = false
  if (hasDb()) {
    try {
      const row = await one<{ count: number | string }>('select count(*)::int as count from users')
      available = Number(row?.count ?? 0) === 0
    } catch {
      available = false
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-6 py-16 lg:px-10">
      {available ? (
        <AuthForm mode="signup" />
      ) : (
        <section className="w-full max-w-sm">
          <h1 className="text-[26px] font-medium tracking-tight">Private setup is locked</h1>
          <p className="mt-3 text-[14px] leading-6 text-ink2">LEads is configured for one private administrator. The first admin account has already been created, so public registration and invitations are disabled.</p>
          <a href="/login" className="mt-6 inline-flex rounded-xl bg-accent px-5 py-3 text-[14px] text-white">Sign in to LEads</a>
        </section>
      )}
    </main>
  )
}
