'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { WorkspaceSwitcher } from './workspace-switcher'
import { NotificationBell } from './notification-bell'

const nav = [
  { href: '/app', label: 'Today' },
  { href: '/app/leads', label: 'Inbox' },
  { href: '/app/pipeline', label: 'Pipeline' },
  { href: '/app/reports', label: 'Reports' },
  { href: '/app/connectors', label: 'Sources' },
  { href: '/bots', label: 'Bots' },
  { href: '/automations', label: 'Automations' },
  { href: '/library', label: 'Library' },
  { href: '/app/team', label: 'Team' },
  { href: '/app/settings', label: 'Settings' },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [me, setMe] = useState<{ user: { name: string; email: string; role: string }; workspace: { name: string; id?: string } } | null>(null)

  useEffect(() => {
    fetch('/api/auth').then((r) => (r.ok ? r.json() : null)).then((data) => {
      if (!data) { router.push('/login'); return }
      setMe(data)
    }).catch(() => undefined)
  }, [router])

  const signOut = async () => {
    await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) })
    router.push('/login')
  }

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-4 pb-24 pt-6 lg:flex-row lg:gap-10 lg:px-8 lg:pb-8 lg:pt-8">
      <aside className="lg:w-52 lg:shrink-0">
        <div className="flex items-baseline justify-between lg:block">
          <div>
            <Link href="/app" className="text-[17px] font-medium tracking-tight">LEads</Link>
            <div className="mt-0.5">{me?.workspace.id ? <WorkspaceSwitcher active={me.workspace.id} /> : <p className="text-[12px] text-ink3">{me?.workspace.name ?? '—'}</p>}</div>
          </div>
          <button type="button" onClick={signOut} className="text-[12px] text-ink3 hover:text-ink lg:hidden">Sign out</button>
        </div>

        <nav className="mt-4 hidden gap-1 lg:mt-7 lg:flex lg:flex-col lg:gap-0.5">
          {nav.map((item) => {
            const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href)
            return (
              <Link key={item.href} href={item.href}
                className={`shrink-0 rounded-lg px-3 py-2 text-[14px] transition-colors ${active ? 'bg-accentSoft text-ink' : 'text-ink2 hover:bg-line2/60 hover:text-ink'}`}>
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="mt-6 hidden border-t border-line pt-4 lg:block">
          <p className="text-[12px] text-ink3">{me?.user.email ?? ''}</p>
          <p className="text-[12px] capitalize text-ink3">{me?.user.role ?? ''}</p>
          <button type="button" onClick={signOut} className="mt-2 text-[12px] text-ink3 hover:text-ink">Sign out</button>
        </div>
      </aside>

      {/* phone: the five things a person does daily, under the thumb */}
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/95 backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="mx-auto flex w-max min-w-full items-stretch justify-start gap-1 overflow-x-auto px-2">
          {nav.slice(0, 5).map((item) => {
            const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href)
            return (
              <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined}
                className={`flex shrink-0 flex-col items-center gap-0.5 px-3 py-2.5 text-[11px] transition-colors ${active ? 'text-ink' : 'text-ink3'}`}>
                <span className={`h-1 w-1 rounded-full transition-colors ${active ? 'bg-ink' : 'bg-transparent'}`} />
                {item.label}
              </Link>
            )
          })}
        </div>
      </nav>

      <main className="min-w-0 flex-1">{children}</main>
    </div>
  )
}

export function PageHead({ title, blurb, right }: { title: string; blurb?: string; right?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
      <div>
        <h1 className="text-[22px] font-medium tracking-tight">{title}</h1>
        {blurb && <p className="mt-1 max-w-[46rem] text-[13px] leading-relaxed text-ink2">{blurb}</p>}
      </div>
      {right}
      <NotificationBell />
        </header>
  )
}
