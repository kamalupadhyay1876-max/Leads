import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth-form'

export const metadata: Metadata = { title: 'Sign in' }
export const dynamic = 'force-dynamic'

export default function LoginPage() {
  console.info('[route-diagnostic] login-page-render')
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-6 py-16 lg:px-10">
      <AuthForm mode="login" />
    </main>
  )
}
