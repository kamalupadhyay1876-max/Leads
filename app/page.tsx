import Link from 'next/link'

const highlights = [
  { number: '01', title: 'One clear inbox', body: 'Bring enquiries, conversations and follow-ups into one calm, organised workspace.' },
  { number: '02', title: 'A pipeline that moves', body: 'See every opportunity, its next step and the work that needs attention.' },
  { number: '03', title: 'Automation with control', body: 'Connect business channels and prepare assistants with explicit review and activation gates.' },
]

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden">
      <div className="mx-auto w-full max-w-[1180px] px-5 pb-16 pt-6 sm:px-8 lg:px-10">
        <header className="flex items-center justify-between border-b border-line pb-5">
          <Link href="/" className="flex items-center gap-3 text-ink no-underline">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#211f1a] text-lg font-extrabold tracking-tighter text-[#d8c49a]">L</span>
            <span><span className="block text-lg font-extrabold tracking-[-.06em]">LEads</span><span className="block text-[10px] font-semibold uppercase tracking-[.16em] text-ink3">Business workspace</span></span>
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            <Link href="/login" className="rounded-xl px-3 py-2 font-medium text-ink2 transition hover:bg-white hover:text-ink">Sign in</Link>
            <Link href="/signup" className="rounded-xl bg-accent px-4 py-2.5 font-semibold text-white shadow-sm transition hover:bg-accent-hover">Create workspace</Link>
          </nav>
        </header>

        <section className="grid items-center gap-12 pb-16 pt-16 lg:grid-cols-[1.1fr_.9fr] lg:gap-16 lg:pb-24 lg:pt-24">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#806a43]" /> BUSINESS, WITHOUT THE NOISE
            </div>
            <h1 className="mt-6 max-w-[700px] text-[42px] font-extrabold leading-[1.04] tracking-[-.055em] sm:text-5xl lg:text-[64px]">
              Every customer conversation. <span className="text-[#806a43]">Clearly in view.</span>
            </h1>
            <p className="mt-6 max-w-[570px] text-base leading-7 text-ink2 sm:text-lg sm:leading-8">
              LEads brings your leads, pipeline, connected channels and business automations into one focused workspace—so your team can spend less time chasing details and more time moving opportunities forward.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="rounded-lg bg-[#211f1a] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#403a2e]">Create your workspace <span aria-hidden="true">→</span></Link>
              <Link href="/login" className="rounded-lg border border-line-strong bg-transparent px-5 py-3.5 text-sm font-semibold text-ink transition hover:bg-white">Sign in</Link>
            </div>
            <p className="mt-4 text-xs text-ink3">Set up your business workspace in a few guided steps.</p>
          </div>

          <div className="relative">
            <div className="relative rounded-xl border border-line bg-white p-4 shadow-[0_12px_40px_rgba(32,28,20,.07)] sm:p-6">
              <div className="flex items-center justify-between border-b border-line pb-4">
                <div><p className="text-sm font-bold">Workspace overview</p><p className="mt-1 text-xs text-ink3">A simple view of what needs attention</p></div>
                <span className="rounded-full bg-accentSoft px-3 py-1 text-[11px] font-semibold text-accent">Overview</span>
              </div>
              <div className="grid grid-cols-3 gap-2 py-5 sm:gap-3">
                {['New leads', 'In progress', 'Follow-ups'].map((item, i) => <div key={item} className="rounded-lg border border-line bg-[#faf8f3] p-3"><p className="text-[10px] text-ink3 sm:text-xs">{item}</p><p className="mt-2 text-xl font-bold tracking-tight sm:text-2xl">{['24', '12', '06'][i]}</p><p className="mt-1 text-[10px] text-ink3">Illustrative</p></div>)}
              </div>
              <div className="space-y-3">
                {['Website enquiry · Today', 'Instagram message · 18 min ago', 'Callback requested · Yesterday'].map((item, i) => <div key={item} className="flex items-center gap-3 rounded-xl border border-line p-3"><span className={`grid h-9 w-9 place-items-center rounded-full text-xs font-bold ${i === 0 ? 'bg-[#f0eade] text-[#665333]' : 'bg-[#f3f0e9] text-ink2'}`}>{['W','I','C'][i]}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{item}</p><p className="mt-1 text-[10px] text-ink3">Example workspace activity</p></div><span className="h-1.5 w-1.5 rounded-full bg-[#806a43]" /></div>)}
              </div>
              <p className="mt-4 text-center text-[10px] text-ink3">Illustrative product preview · no customer data shown</p>
            </div>
          </div>
        </section>

        <section className="border-t border-line py-10 sm:py-14">
          <div className="max-w-xl"><p className="muted-label">Built around the work that matters</p><h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Clarity for every step of the customer journey.</h2></div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {highlights.map((item) => <article key={item.number} className="surface-card p-5 sm:p-6"><p className="text-xs font-semibold tracking-widest text-[#806a43]">{item.number}</p><h3 className="mt-5 text-base font-bold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-ink2">{item.body}</p></article>)}
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-xs text-ink3">
          <p>© {new Date().getFullYear()} LEads. A clearer way to work.</p>
          <div className="flex gap-4"><Link href="/privacy" className="hover:text-ink">Privacy</Link><Link href="/terms" className="hover:text-ink">Terms</Link><Link href="/help" className="hover:text-ink">Help</Link></div>
        </footer>
      </div>
    </main>
  )
}
