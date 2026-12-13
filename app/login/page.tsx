import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth-form'

export const metadata: Metadata = { title: 'Sign in' }

export default function LoginPage() {
  return (
    <main className="auth-page-glow mx-auto flex min-h-screen w-full max-w-[1080px] items-center justify-center px-6 py-16 lg:px-10">
      <AuthForm mode="login" />
    </main>
  )
}
