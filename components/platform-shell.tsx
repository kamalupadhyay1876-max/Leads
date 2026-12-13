'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const items = [
  { href: '/platform', label: 'Overview', anchor: '' },
  { href: '/platform#businesses', label: 'Businesses', anchor: 'businesses' },
  { href: '/platform#users', label: 'Users & access', anchor: 'users' },
  { href: '/platform#plans', label: 'Plans & billing', anchor: 'plans' },
  { href: '/platform#usage', label: 'Usage', anchor: 'usage' },
  { href: '/platform#operations', label: 'Operations', anchor: 'operations' },
  { href: '/platform#payments', label: 'Payment review', anchor: 'payments' },
  { href: '/platform#audit', label: 'Audit trail', anchor: 'audit' },
  { href: '/platform#settings', label: 'Platform settings', anchor: 'settings' },
  { href: '/platform#integrations', label: 'Global integrations', anchor: 'integrations' },
]

export function PlatformShell({ children, email, name, role, workspaceAvailable }: {
  children: React.ReactNode
  email: string
  name: string
  role: string
  workspaceAvailable: boolean
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [activeAnchor, setActiveAnchor] = useState('')

  useEffect(() => {
    const sync = () => setActiveAnchor(window.location.hash.slice(1))
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [pathname])

  async function signOut() {
    await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    })
    router.replace('/login')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#f5f2ec] text-[#201e19] lg:flex">
      <aside className="flex w-full flex-col border-b border-[#e8e1d5] bg-[#211f1a] text-[#f8f5ef] lg:sticky lg:top-0 lg:h-screen lg:w-[252px] lg:shrink-0 lg:border-b-0 lg:border-r lg:border-[#39352d]">
        <div className="flex items-center gap-3 border-b border-[#39352d] px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#d8c49a] text-lg font-extrabold tracking-tight text-[#211f1a]">L</span>
          <div className="min-w-0">
            <p className="text-[17px] font-bold tracking-[-.05em]">LEads</p>
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[.16em] text-[#b8ad98]">Platform console</p>
          </div>
        </div>
        <div className="hidden px-5 pt-6 lg:block">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#a69a84]">Control plane</p>
          <p className="mt-2 text-sm font-medium text-[#f2ead9]">Platform operations</p>
        </div>
        <nav aria-label="Platform navigation" className="flex gap-1 overflow-x-auto px-3 py-3 lg:flex-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-3 lg:py-6">
          {items.map((item, index) => {
            const active = index === 0 ? pathname === '/platform' && !activeAnchor : pathname === '/platform' && activeAnchor === item.anchor
            return (
              <Link key={item.href} href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-10 shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition ${active ? 'bg-[#39352d] text-[#f4e7c9]' : 'text-[#c7beae] hover:bg-[#302d26] hover:text-white'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-[#d8c49a]' : 'bg-[#766e60]'}`} />
                {item.label}
              </Link>
            )
          })}
        </nav>
        <div className="hidden border-t border-[#39352d] p-4 lg:block">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#39352d] text-xs font-semibold text-[#e5d3ac]">{(name || email || 'S').slice(0,1).toUpperCase()}</span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{name || 'Platform owner'}</p>
              <p className="truncate text-[11px] text-[#a69a84]">{email}</p>
              <p className="mt-1 text-[9px] font-bold uppercase tracking-[.14em] text-[#d8c49a]">{role.replace('_',' ')}</p>
            </div>
          </div>
          {workspaceAvailable && <Link href="/workspace" className="mt-4 block rounded-lg border border-[#514a3c] px-3 py-2 text-xs font-medium text-[#d7cdbb] hover:bg-[#302d26]">Open workspace</Link>}
          <button type="button" onClick={signOut} className="mt-2 w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-[#c7beae] hover:bg-[#302d26] hover:text-white">Sign out</button>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[#39352d] px-4 py-3 lg:hidden">
          <span className="truncate text-[11px] text-[#c7beae]">{email} · {role.replace('_',' ')}</span>
          {workspaceAvailable && <Link href="/workspace" className="shrink-0 rounded-md border border-[#514a3c] px-3 py-1.5 text-[11px] text-[#f8f5ef]">Workspace</Link>}
          <button type="button" onClick={signOut} className="shrink-0 rounded-md border border-[#514a3c] px-3 py-1.5 text-[11px] text-[#f8f5ef]">Sign out</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-9 lg:py-8">
        <div className="mx-auto w-full max-w-[1440px]">{children}</div>
      </main>
    </div>
  )
}
