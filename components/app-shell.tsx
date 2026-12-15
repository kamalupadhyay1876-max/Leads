'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { WorkspaceSwitcher } from './workspace-switcher'
import { NotificationBell } from './notification-bell'

const groups = [
  { title: 'WORK', items: [
    { href: '/app', label: 'Today', hint: 'Overview' },
    { href: '/app/leads', label: 'Lead inbox', hint: 'Capture and follow up' },
    { href: '/app/pipeline', label: 'Pipeline', hint: 'Track deal progress' },
  ]},
  { title: 'ENGAGE', items: [
    { href: '/app/connectors', label: 'Lead sources', hint: 'Forms and channels' },
    { href: '/bots', label: 'Bots', hint: 'WhatsApp and Instagram' },
    { href: '/automations', label: 'Automations', hint: 'Rules and follow-ups' },
  ]},
  { title: 'INSIGHTS', items: [
    { href: '/app/reports', label: 'Reports', hint: 'Performance' },
    { href: '/app/monitoring', label: 'Activity & health', hint: 'System and team activity' },
  ]},
  { title: 'WORKSPACE', items: [
    { href: '/app/team', label: 'Team', hint: 'People and access' },
    { href: '/library', label: 'Library', hint: 'Templates and resources' },
    { href: '/app/settings', label: 'Settings', hint: 'Workspace preferences' },
    { href: '/billing', label: 'Billing', hint: 'Plans and payments' },
  ]},
]
const flat = groups.flatMap(group => group.items)
const guide = [
  { title: 'Your lead inbox', body: 'Every new enquiry arrives here. Open a lead to add notes, set its stage, record value and follow up. Start here when a customer contacts you.', href: '/app/leads', action: 'Open lead inbox' },
  { title: 'Your sales pipeline', body: 'Move leads from new to contacted, qualified, won or lost. Keep the next action clear and avoid losing enquiries between conversations.', href: '/app/pipeline', action: 'View pipeline' },
  { title: 'Your control room', body: 'Check recent activity, connected sources, bot and automation status, and service health from one place. Alerts should point to a fix, not just show a number.', href: '/app/monitoring', action: 'Open monitoring' },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [me, setMe] = useState<{ user: { name: string; email: string; role: string }; workspace: { name: string; id?: string } } | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [tourStep, setTourStep] = useState(-1)

  useEffect(() => {
    fetch('/api/auth').then((r) => (r.ok ? r.json() : null)).then((data) => {
      if (!data) { router.push('/login'); return }
      setMe(data)
      if (!localStorage.getItem('leads_product_tour_v1')) setTourStep(0)
    }).catch(() => undefined)
  }, [router])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen(true) }
      if (event.key === 'Escape') { setSearchOpen(false); setMobileOpen(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => { setMobileOpen(false) }, [pathname])

  const current = flat.find(item => item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href))
  const filtered = useMemo(() => flat.filter(item => (item.label + ' ' + item.hint).toLowerCase().includes(query.toLowerCase())), [query])
  const signOut = async () => {
    await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) })
    router.push('/login')
  }
  const finishTour = () => { localStorage.setItem('leads_product_tour_v1', 'done'); setTourStep(-1) }

  const navLinks = (mobile = false) => groups.map(group => (
    <section key={group.title} className="mb-5">
      <p className="mb-1.5 px-3 text-[10px] font-semibold tracking-[0.13em] text-ink3">{group.title}</p>
      <div className="space-y-0.5">
        {group.items.map(item => {
          const active = item.href === '/app' ? pathname === '/app' : pathname.startsWith(item.href)
          return <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined}
            className={`group flex items-center justify-between rounded-lg px-3 py-2.5 text-[13px] transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${active ? 'bg-accentSoft font-medium text-ink' : 'text-ink2 hover:bg-line2/60 hover:text-ink'}`}>
            <span>{item.label}</span>{active && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
          </Link>
        })}
      </div>
    </section>
  ))

  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto flex min-h-screen w-full max-w-[1440px]">
        <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r border-line bg-canvas px-4 py-5 lg:flex">
          <div className="px-2">
            <Link href="/app" className="text-[18px] font-semibold tracking-[-0.04em] text-ink">LEads<span className="text-accent">.</span></Link>
            <div className="mt-2 min-h-8">{me?.workspace.id ? <WorkspaceSwitcher active={me.workspace.id} /> : <p className="text-[12px] text-ink3">{me?.workspace.name ?? 'Loading workspace…'}</p>}</div>
          </div>
          <div className="mt-7 min-h-0 flex-1 overflow-y-auto pr-1">{navLinks()}</div>
          <div className="border-t border-line pt-4">
            <p className="truncate px-2 text-[12px] text-ink">{me?.user.name || me?.user.email || 'Your account'}</p>
            <p className="mt-0.5 px-2 text-[11px] capitalize text-ink3">{me?.user.role ?? 'Workspace member'}</p>
            <button type="button" onClick={signOut} className="mt-3 rounded-lg px-2 py-2 text-[12px] text-ink3 transition-colors hover:bg-line2/60 hover:text-ink">Sign out</button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-[62px] items-center justify-between border-b border-line bg-canvas/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button type="button" aria-label="Open navigation" onClick={() => setMobileOpen(true)} className="rounded-lg border border-line px-3 py-2 text-[12px] text-ink2 lg:hidden">Menu</button>
              <Link href="/app" className="text-[16px] font-semibold tracking-tight lg:hidden">LEads<span className="text-accent">.</span></Link>
              <div className="hidden min-w-0 sm:block">
                <p className="truncate text-[13px] font-medium text-ink">{current?.label ?? 'Workspace'}</p>
                <p className="truncate text-[11px] text-ink3">{me?.workspace.name ?? 'Your workspace'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setSearchOpen(true)} className="hidden items-center gap-5 rounded-lg border border-line px-3 py-2 text-[12px] text-ink3 transition-colors hover:border-ink/30 hover:text-ink sm:flex">
                <span>Find a page</span><kbd className="rounded border border-line px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
              </button>
              <button type="button" onClick={() => router.push('/setup')} className="hidden rounded-lg border border-line px-3 py-2 text-[12px] text-ink2 transition-colors hover:border-ink/30 hover:text-ink sm:block">Setup guide</button>
              <NotificationBell />
              <button type="button" onClick={signOut} className="hidden rounded-lg px-2 py-2 text-[12px] text-ink3 hover:text-ink sm:block lg:hidden">Sign out</button>
            </div>
          </header>
          <main className="min-w-0 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>

      {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden">
        <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/30" />
        <aside className="absolute inset-y-0 left-0 flex w-[min(86vw,320px)] flex-col border-r border-line bg-canvas px-4 py-5 shadow-xl">
          <div className="flex items-center justify-between px-2"><span className="text-[18px] font-semibold">LEads<span className="text-accent">.</span></span><button type="button" onClick={() => setMobileOpen(false)} className="rounded-lg border border-line px-3 py-1.5 text-[12px]">Close</button></div>
          <div className="mt-6 min-h-0 flex-1 overflow-y-auto">{navLinks(true)}</div>
          <div className="border-t border-line pt-3"><p className="truncate px-2 text-[12px] text-ink2">{me?.user.email}</p><button type="button" onClick={signOut} className="mt-2 px-2 py-2 text-[12px] text-ink3">Sign out</button></div>
        </aside>
      </div>}

      {searchOpen && <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/30 px-4 pt-[14vh]" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false) }}>
        <section role="dialog" aria-modal="true" aria-label="Find a page" className="w-full max-w-[480px] overflow-hidden rounded-2xl border border-line bg-canvas shadow-2xl">
          <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search pages…" className="w-full border-b border-line bg-transparent px-5 py-4 text-[14px] outline-none" />
          <div className="max-h-[55vh] overflow-y-auto p-2">
            {filtered.map(item => <Link key={item.href} href={item.href} onClick={() => { setSearchOpen(false); setQuery('') }} className="flex items-center justify-between rounded-lg px-3 py-3 text-[13px] text-ink hover:bg-surface"><span>{item.label}</span><span className="text-[11px] text-ink3">{item.hint}</span></Link>)}
            {filtered.length === 0 && <p className="px-3 py-5 text-[13px] text-ink3">No matching page.</p>}
          </div>
          <div className="border-t border-line px-4 py-2 text-[10px] text-ink3">Press Esc to close</div>
        </section>
      </div>}

      {tourStep >= 0 && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-4 py-8">
        <section role="dialog" aria-modal="true" aria-labelledby="tour-title" className="w-full max-w-[480px] rounded-2xl border border-line bg-canvas p-6 shadow-2xl sm:p-7">
          <div className="flex items-center justify-between"><p className="text-[10px] font-semibold tracking-[0.14em] text-ink3">YOUR 60-SECOND TOUR · {tourStep + 1}/3</p><button type="button" onClick={finishTour} className="text-[12px] text-ink3 hover:text-ink">Skip</button></div>
          <div className="mt-4 flex gap-1">{guide.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= tourStep ? 'bg-accent' : 'bg-line'}`} />)}</div>
          <h2 id="tour-title" className="mt-6 text-[22px] font-semibold tracking-tight">{guide[tourStep].title}</h2>
          <p className="mt-3 text-[14px] leading-7 text-ink2">{guide[tourStep].body}</p>
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <Link href="/setup" onClick={finishTour} className="text-[12px] text-ink2 underline underline-offset-4">Open setup wizard</Link>
            <div className="flex items-center gap-2">
              {tourStep > 0 && <button type="button" onClick={() => setTourStep(s => s - 1)} className="rounded-lg border border-line px-3 py-2 text-[12px]">Back</button>}
              <Link href={guide[tourStep].href} onClick={finishTour} className="rounded-lg bg-ink px-4 py-2.5 text-[12px] font-medium text-canvas transition-transform duration-150 hover:-translate-y-0.5">{guide[tourStep].action}</Link>
              {tourStep < 2 && <button type="button" onClick={() => setTourStep(s => s + 1)} className="rounded-lg border border-line px-3 py-2 text-[12px]">Next</button>}
              {tourStep === 2 && <button type="button" onClick={finishTour} className="rounded-lg border border-line px-3 py-2 text-[12px]">Finish</button>}
            </div>
          </div>
        </section>
      </div>}
    </div>
  )
}

export function PageHead({ title, blurb, right }: { title: string; blurb?: string; right?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-ink">{title}</h1>
        {blurb && <p className="mt-1 max-w-[46rem] text-[13px] leading-relaxed text-ink2">{blurb}</p>}
      </div>
      <div className="flex items-center gap-2">{right}</div>
    </header>
  )
}
