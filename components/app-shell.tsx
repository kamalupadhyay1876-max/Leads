'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const nav = [
  { href: '/workspace', label: 'Inbox' },
  { href: '/workspace/pipeline', label: 'Pipeline' },
  { href: '/workspace/reports', label: 'Reports' },
  { href: '/workspace/connectors', label: 'Connectors' },
  { href: '/workspace/automations', label: 'AI Automations' },
  { href: '/workspace/settings', label: 'Settings' },
  { href: '/workspace/team', label: 'Team' },
  { href: '/billing', label: 'Billing' },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [me, setMe] = useState<{ user: { name: string; email: string; role: string }; workspace: { id: string; name: string } } | null>(null)
  const [workspaces, setWorkspaces] = useState<{id:string;name:string;role:string}[]>([])
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)

  useEffect(() => {
    fetch('/api/auth').then((r) => (r.ok ? r.json() : null)).then(async (data) => {
      if (!data) { router.push('/login'); return }
      setMe(data)
      const [w, p] = await Promise.all([fetch('/api/workspaces'), fetch('/api/platform')])
      if (w.ok) { const wd = await w.json(); setWorkspaces(wd.workspaces ?? []) }
      setIsPlatformAdmin(p.ok)
    }).catch(() => undefined)
  }, [router])

  const switchWorkspace = async (workspaceId:string) => {
    const response = await fetch('/api/workspaces', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({workspaceId}) })
    if (response.ok) { router.refresh(); window.location.reload() }
  }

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
            {workspaces.length > 1 && <select aria-label="Switch workspace" value={me?.workspace.id ?? ''} onChange={e=>switchWorkspace(e.target.value)} className="mt-2 w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-xs">{workspaces.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select>}
          </div>
          <button type="button" onClick={signOut} className="text-[12px] text-ink3 hover:text-ink lg:hidden">Sign out</button>
        </div>

        <nav className="mt-4 flex gap-1 overflow-x-auto pb-1 lg:mt-7 lg:flex-col lg:gap-0.5 lg:overflow-visible">
          {nav.map((item) => {
            const active = item.href === '/workspace' ? pathname === '/workspace' : pathname.startsWith(item.href)
            return (
              <Link key={item.href} href={item.href}
                className={`shrink-0 rounded-lg px-3 py-2 text-[14px] transition-colors ${active ? 'bg-accentSoft text-ink' : 'text-ink2 hover:bg-line2/60 hover:text-ink'}`}>
                {item.label}
              </Link>
            )
          })}
        </nav>
        {isPlatformAdmin && <Link href="/platform" className="mt-3 block rounded-lg px-3 py-2 text-[13px] font-medium text-accent hover:bg-accentSoft">Super Admin</Link>}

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
