import type { Metadata } from 'next'
import Link from 'next/link'
import { ResetForm } from '@/components/reset-forms'

export const metadata: Metadata = { title: 'Choose a new password', robots: { index: false, follow: false } }

export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const token = (Array.isArray(params.token) ? params.token[0] : params.token) ?? ''
  return (
    <main className="auth-page-glow flex min-h-screen w-full flex-col items-center justify-center px-5 py-12">
      {token ? <ResetForm token={token} /> : (
        <>
          <h1 className="text-[22px] font-medium tracking-tight">That link is incomplete</h1>
          <p className="mt-2 text-[14px] text-ink2">Open the link from the email again, or ask for a new one.</p>
          <p className="mt-4 text-[13px]"><Link href="/forgot" className="underline">Ask for a new link</Link></p>
        </>
      )}
    </main>
  )
}
