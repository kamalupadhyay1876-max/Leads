import type { Metadata } from 'next'
import { AuthForm } from '@/components/auth-form'
import { getSession } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { databaseErrorSummary } from '@/lib/db'

export const metadata: Metadata = { title: 'Sign in' }
export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  let session = null
  try {
    session = await getSession()
  } catch (error) {
    // A database outage must not turn the public login route into a redirect loop.
    console.error('[auth] login session check failed', databaseErrorSummary(error))
  }
  const requestHeaders = await headers()
  console.info('[route-diagnostic] login-page-render', {
    hasSession: Boolean(session),
    originalPath: requestHeaders.get('x-leads-original-path'),
    host: requestHeaders.get('host'),
  })
  if (session) redirect('/app')
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1080px] items-center px-6 py-16 lg:px-10">
      <AuthForm mode="login" />
    </main>
  )
}
