import type { Metadata } from 'next'
import Link from 'next/link'
import { canSend } from '@/lib/mailer'

const rows = [
  ['Instagram & Facebook ads', 'Meta lead forms pulled through the Graph API, tagged with the ad that paid for them.'],
  ['Your website form', 'One POST to a private URL. Works with any site, any builder.'],
  ['WhatsApp', 'Cloud API webhook, with the verification handshake handled.'],
  ['Google Sheets', 'New rows pulled from a sheet you already keep.'],
  ['CSV export', 'Paste a spreadsheet from anywhere else. Columns are matched for you.'],
  ['By hand', 'Type one in when someone calls.'],
]

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const base = new URL(process.env.APP_URL ?? 'http://localhost:3000')
  return {
    title: { absolute: 'LEads — every lead in one place' },
    description: 'Connect your forms, sheets, ads and WhatsApp. Every lead lands in one inbox with the source attached.',
    robots: { index: true, follow: true },
    alternates: { canonical: new URL('/', base).toString() },
  }
}

export default function Home() {
  const signupAvailable = canSend()
  return (
    <main className="mx-auto w-full max-w-[1080px] px-6 py-16 lg:px-10">
      <header className="flex items-baseline justify-between">
        <p className="text-[17px] font-medium tracking-tight">LEads</p>
        <nav className="flex items-center gap-6 text-[14px]">
          <Link href="/login" className="text-ink2 hover:text-ink">Sign in</Link>
          {signupAvailable ? <Link href="/signup" className="rounded-xl bg-accent px-4 py-2 text-white">Create a workspace</Link> : <span className="text-ink3">Pilot signups paused</span>}
        </nav>
      </header>

      <section className="mt-20 max-w-[38rem]">
        <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight lg:text-[52px]">
          Every lead in one place, whatever it came from.
        </h1>
        <p className="mt-5 text-[17px] leading-relaxed text-ink2">
          Ads, forms, sheets and WhatsApp all land in one inbox with the source attached. Connect a channel
          once; after that you never chase a lead across three apps again.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {signupAvailable ? <Link href="/signup" className="rounded-xl bg-accent px-5 py-3 text-[15px] text-white">Start free</Link> : <p className="max-w-[24rem] text-[14px] leading-relaxed text-ink3">New workspace signups are paused until email verification is configured.</p>}
          <Link href="/login" className="rounded-xl border border-line px-5 py-3 text-[15px] text-ink">I have an account</Link>
        </div>
      </section>

      <section className="mt-20 border-t border-line pt-10">
        <h2 className="text-[15px] uppercase tracking-wide text-ink3">Sources</h2>
        <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2">
          {rows.map(([name, blurb]) => (
            <div key={name}>
              <p className="text-[16px] font-medium">{name}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-ink2">{blurb}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20 border-t border-line pt-10">
        <h2 className="text-[15px] uppercase tracking-wide text-ink3">What it does not do</h2>
        <ul className="mt-5 space-y-2 text-[14px] leading-relaxed text-ink2">
          <li>It does not send cold messages, run ads, or message your customers for you.</li>
          <li>It does not invent a price or a promise. It stores what came in and shows you where it came from.</li>
          <li>It does not share your data with other workspaces. Every query is scoped to your workspace id.</li>
        </ul>
      </section>

      <footer className="mt-20 border-t border-line pt-6 text-[13px] text-ink3">
        <p>LEads · PostgreSQL-backed lead workspace{signupAvailable ? <> · <Link href="/signup" className="underline">create a workspace</Link></> : null}</p>
      </footer>
    </main>
  )
}
