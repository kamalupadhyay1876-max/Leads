import { redirect } from 'next/navigation'
import { getPlatformAdmin } from '@/lib/platform-admin'
import { getSession } from '@/lib/auth'
import { PlatformShell } from '@/components/platform-shell'

export const dynamic = 'force-dynamic'

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const admin = await getPlatformAdmin()
  if (!admin || admin.role !== 'super_admin') redirect('/login')
  const workspace = await getSession()
  return (
    <PlatformShell
      email={admin.email}
      name={admin.name}
      role={admin.role}
      workspaceAvailable={Boolean(workspace)}
    >
      {children}
    </PlatformShell>
  )
}
