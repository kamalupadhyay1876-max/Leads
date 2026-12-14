import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { getSession } from '@/lib/auth'
import { hasDb, one, databaseErrorSummary } from '@/lib/db'
import { AppShell } from '@/components/app-shell'
import { getEntitlement } from '@/lib/entitlements'

export const metadata: Metadata = { title: 'Workspace', robots: { index: false, follow: false } }
export const dynamic = 'force-dynamic'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers()
  const originalPath = requestHeaders.get('x-leads-original-path') ?? ''
  console.info(`[route-diagnostic] workspace-layout-path original=${JSON.stringify(originalPath)} protected=${originalPath === '/app' || originalPath.startsWith('/app/')}`)
  console.info('[route-diagnostic] workspace-layout-render', {
    originalPath,
    host: requestHeaders.get('host'),
    middlewareRewrite: requestHeaders.get('x-middleware-rewrite'),
  })
  // Defence in depth: this layout must never gate public pages. Middleware overwrites this
  // request header from the actual URL path, so a caller cannot spoof the route classification.
  if (originalPath !== '/app' && !originalPath.startsWith('/app/')) return children

  // Authorize in the data layer, not in middleware: CVE-2025-29927 bypassed middleware-only checks.
  let session = null
  let sessionCheckFailed = false
  try {
    session = await getSession()
  } catch (error) {
    sessionCheckFailed = true
    console.error('[auth] workspace session check failed', databaseErrorSummary(error))
  }

  if (!session) {
    // With no database there is no session to check and no data to protect, so a redirect to a
    // login page that cannot work would just be a loop. Say what is wrong instead.
    if (!hasDb()) {
      return (
        <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6">
          <h1 className="text-[22px] font-medium tracking-tight">Database not configured</h1>
          <p className="mt-3 text-[14px] leading-relaxed text-ink2">
            LEads has no in-memory mode, on purpose: a lead product that forgets is not a lead product.
            Set <code className="rounded bg-line2 px-1.5 py-0.5 font-mono text-[12px]">DATABASE_URL</code> and{' '}
            <code className="rounded bg-line2 px-1.5 py-0.5 font-mono text-[12px]">ENCRYPTION_KEY</code> on the
            server, then reload. The schema creates itself on the first request.
          </p>
          <p className="mt-4 text-[13px] text-ink3">
            <a href="/api/health" className="underline">/api/health</a> shows exactly what the server is missing.
          </p>
        </main>
      )
    }
    // A missing cookie is not proof that the database is healthy. Probe PostgreSQL before
    // redirecting, and keep infrastructure/auth failures distinct from a normal signed-out user.
    try {
      const probe = await one<{ ok: number }>('select 1 as ok')
      if (probe?.ok !== 1) throw new Error('Database health probe returned an unexpected result.')
    } catch (error) {
      console.error('[auth] workspace database probe failed', databaseErrorSummary(error))
      return (
        <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6">
          <h1 className="text-[22px] font-medium tracking-tight">Database temporarily unavailable</h1>
          <p className="mt-3 text-[14px] leading-relaxed text-ink2">
            LEads could not verify your session because the database is not responding. Your data has not
            been deleted. Wait a moment, then reload this page.
          </p>
          <p className="mt-4 text-[13px] text-ink3">
            <a href="/api/health" className="underline">Check database health</a>
          </p>
        </main>
      )
    }
    if (sessionCheckFailed) {
      return (
        <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center px-6">
          <h1 className="text-[22px] font-medium tracking-tight">Unable to verify session</h1>
          <p className="mt-3 text-[14px] leading-relaxed text-ink2">
            The database is reachable, but session validation failed. Reload the page. If this continues,
            contact the deployment owner.
          </p>
          <p className="mt-4 text-[13px] text-ink3">
            <a href="/api/health" className="underline">Check database health</a>
          </p>
        </main>
      )
    }
    redirect('/login')
  }
  const entitlement = await getEntitlement(session.workspaceId).catch(() => null)
  return (
    <AppShell>
      {entitlement && entitlement.status !== 'active' && (
        <div className={`mb-5 flex flex-wrap items-baseline justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
          entitlement.status === 'expired' || entitlement.status === 'suspended'
            ? 'border-[#9B3B24]/30 bg-[#9B3B24]/5'
            : 'border-line bg-surface'
        }`}>
          <p className="text-[13px] text-ink">{entitlement.headline}</p>
          <a href="/billing" className="text-[12px] text-ink underline decoration-line underline-offset-4">
            {entitlement.status === 'trial' ? 'See plans' : 'Pay now'}
          </a>
        </div>
      )}
      {children}
    </AppShell>
  )
}
