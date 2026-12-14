import type { Metadata } from 'next'
import { Verify } from '@/components/verify'

export const metadata: Metadata = { title: 'Verify your email' }

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return <Verify token={token ?? ''} />
}
