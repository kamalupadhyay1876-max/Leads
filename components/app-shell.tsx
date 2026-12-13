'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const nav = [
  { href: '/workspace', label: 'Inbox', section: 'Workspace' },
  { href: '/workspace/pipeline', label: 'Pipeline' },
  { href: '/workspace/reports', label: 'Reports' },
  { href: '/workspace/automations', label: 'AI Automations', section: 'Growth' },
  { href: '/workspace/connectors', label: 'Integrations' },
  { href: '/workspace/team', label: 'Team & access', section: 'Manage' },
  { href: '/workspace/settings', label: 'Settings' },
  { href: '/billing', label: 'Plan & billing' },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [me, setMe] = useState<{ user: { name: string; email: string; role: string }; workspace: { id: string; name: string } } | null>(null)
  const [workspaces, setWorkspaces] = useState<{id:string;name:string;role:string}[]>([])
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [switching, setSwitching] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/auth').then((r) => (r.ok ? r.json() : null)).then(async (data) => {
      if (!alive) return
      if (!data) { router.replace('/login'); return }
      setMe(data)
      const [w, p] = await Promise.all([fetch('/api/workspaces'), fetch('/api/platform')])
      if (!alive) return
      if (w.ok) { const wd = await w.json(); setWorkspaces(wd.workspaces ?? []) }
      setIsPlatformAdmin(p.ok)
    }).catch(() => undefined).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [router])

  const switchWorkspace = async (workspaceId:string) => {
    if (switching) return
    setSwitching(true)
    try {
      const response = await fetch('/api/workspaces', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({workspaceId}) })
      if (response.ok) { router.refresh(); window.location.reload() }
    } finally { setSwitching(false) }
  }

  const signOut = async () => {
    await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) })
    router.replace('/login')
    router.refresh()
  }

  const isActive = (href: string) => href === '/workspace' ? pathname === href : pathname === href || pathname.startsWith(href + '/')
  const initials = (me?.user.name || me?.user.email || 'L').trim().slice(0, 1).toUpperCase()

  return (
    <div className="workspace-frame">
      <aside className="workspace-sidebar" aria-label="Main navigation">
        <div className="workspace-brand">
          <div className="workspace-brand-mark" aria-hidden="true">L</div>
          <div className="min-w-0 flex-1">
            <Link href="/workspace" className="text-[18px] font-extrabold tracking-[-.06em] text-ink no-underline">LEads</Link>
            <p className="mt-0.5 truncate text-[11px] text-ink3">{me?.workspace.name ?? 'Your workspace'}</p>
          </div>
          <span className="rounded-full border border-line bg-surface2 px-2 py-1 text-[10px] font-semibold text-ink3">CRM</span>
        </div>

        {workspaces.length > 1 && (
          <label className="mt-4 block px-1">
            <span className="muted-label">Workspace</span>
            <select aria-label="Switch workspace" disabled={switching} value={me?.workspace.id ?? ''} onChange={e=>switchWorkspace(e.target.value)} className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs">
              {workspaces.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
        )}

        <nav className="workspace-nav" aria-label="Workspace sections">
          {nav.filter((item) => {
            const role = me?.user.role
            if (role === 'member') return ['Inbox', 'Pipeline', 'Reports'].includes(item.label)
            if (role === 'admin') return item.label !== 'Plan & billing'
            return true
          }).map((item) => {
            const active = isActive(item.href)
            return (
              <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined}>
                <span className="nav-dot" aria-hidden="true" />
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="workspace-sidebar-footer">
          {isPlatformAdmin && <Link href="/platform" className="mb-4 flex items-center justify-between rounded-lg border border-[#d8cfbf] bg-[#f8f5ef] px-3 py-2.5 text-xs font-semibold text-[#665333] hover:bg-[#f0eade]">Open platform console <span aria-hidden="true">→</span></Link>}
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accentSoft text-sm font-bold text-accent">{initials}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-semibold text-ink">{me?.user.name || 'Account'}</p>
              <p className="truncate text-[11px] text-ink3">{me?.user.email || ''}</p>
            </div>
          </div>
          <button type="button" onClick={signOut} className="mt-4 w-full rounded-xl border border-line px-3 py-2 text-left text-xs font-medium text-ink2 transition hover:bg-surface2 hover:text-ink">Sign out</button>
        </div>
      </aside>

      <main className="workspace-content">
        <div className="workspace-topline">
          <div className="workspace-mobile-brand">
            <span className="workspace-brand-mark">L</span>
            <span className="text-sm font-extrabold tracking-tight">LEads</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {loading ? <span className="text-xs text-ink3">Loading workspace…</span> : me && <span className="hidden text-xs text-ink3 sm:inline">{me.workspace.name}</span>}
            {isPlatformAdmin && <Link href="/platform" className="rounded-lg border border-line bg-white px-3 py-2 text-xs font-semibold text-ink2 hover:bg-surface2">Platform console</Link>}
            <button type="button" onClick={signOut} className="rounded-lg border border-line bg-white px-3 py-2 text-xs font-medium text-ink2 transition hover:bg-surface2 lg:hidden">Sign out</button>
          </div>
        </div>
        {children}
      </main>
    </div>
  )
}

export function PageHead({ title, blurb, right }: { title: string; blurb?: string; right?: React.ReactNode }) {
  return (
    <header className="page-head-premium">
      <div>
        <h1>{title}</h1>
        {blurb && <p>{blurb}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </header>
  )
}
