import Link from 'next/link'

const rows = [
  ['One private owner', 'The first authorised setup creates the sole administrator. Additional accounts and invitations stay disabled.'],
  ['One lead inbox', 'Keep incoming leads, notes, follow-ups and pipeline stages in one private workspace.'],
  ['Connected services', 'Configure supported Google, Meta, WhatsApp, email and Redis credentials from the admin settings.'],
]

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-[1080px] px-6 py-16 lg:px-10">
      <header className="flex items-baseline justify-between">
        <p className="text-[17px] font-medium tracking-tight">LEads · Private CRM</p>
        <nav className="flex items-center gap-6 text-[14px]">
          <Link href="/login" className="text-ink2 hover:text-ink">Sign in</Link>
          <Link href="/signup" className="rounded-xl bg-accent px-4 py-2 text-white">First-time admin setup</Link>
        </nav>
      </header>

      <section className="mt-20 max-w-[38rem]">
        <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight lg:text-[52px]">
          Your leads, in one private workspace.
        </h1>
        <p className="mt-5 text-[17px] leading-relaxed text-ink2">
          LEads is configured for one owner-admin, not a public SaaS or multi-user product. Create the first admin account with the private setup code, then sign in to manage your leads and integrations.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/signup" className="rounded-xl bg-accent px-5 py-3 text-[15px] text-white">Set up first admin</Link>
          <Link href="/login" className="rounded-xl border border-line px-5 py-3 text-[15px] text-ink">Sign in</Link>
        </div>
      </section>

      <section className="mt-20 border-t border-line pt-10">
        <h2 className="text-[15px] uppercase tracking-wide text-ink3">Private workspace</h2>
        <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2">
          {rows.map(([name, blurb]) => (
            <div key={name}>
              <p className="text-[16px] font-medium">{name}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-ink2">{blurb}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mt-20 border-t border-line pt-6 text-[13px] text-ink3">
        <p>LEads · private single-admin CRM · <Link href="/login" className="underline">sign in</Link></p>
      </footer>
    </main>
  )
}
