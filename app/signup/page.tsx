import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth-form'

export const metadata: Metadata = { title: 'Create a workspace' }
export const dynamic = 'force-dynamic'

export default function SignupPage() {
  console.info('[route-diagnostic] signup-page-render')
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-6 py-16 lg:px-10">
      <AuthForm mode="signup" />
    </main>
  )
}
