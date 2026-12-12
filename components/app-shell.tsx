'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const nav = [
  { href: '/app', label: 'Inbox' },
  { href: '/app/pipeline', label: 'Pipeline' },
  { href: '/app/reports', label: 'Reports' },
  { href: '/app/connectors', label: 'Connectors' },
  { href: '/app/team', label: 'Team' },
  { href: '/app/settings', label: 'Settings' },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [me, setMe] = useState<{ user: { name: string; email: string; role: string }; workspace: { name: string } } | null>(null)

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
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-4 py-6 lg:flex-row lg:gap-10 lg:px-8 lg:py-8">
      <aside className="lg:w-52 lg:shrink-0">
        <div className="flex items-baseline justify-between lg:block">
          <div>
            <Link href="/app" className="text-[17px] font-medium tracking-tight">LEads</Link>
            <p className="mt-0.5 text-[12px] text-ink3">{me?.workspace.name ?? '—'}</p>
          </div>
          <button type="button" onClick={signOut} className="text-[12px] text-ink3 hover:text-ink lg:hidden">Sign out</button>
        </div>

        <nav className="mt-4 flex gap-1 overflow-x-auto pb-1 lg:mt-7 lg:flex-col lg:gap-0.5 lg:overflow-visible">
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
    </header>
  )
}
