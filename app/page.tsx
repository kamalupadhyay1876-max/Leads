import type { Metadata } from 'next'
import Link from 'next/link'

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
  return (
    <main className="mx-auto w-full max-w-[1080px] px-6 py-16 lg:px-10">
      <header className="flex items-baseline justify-between">
        <p className="text-[17px] font-medium tracking-tight">LEads</p>
        <nav className="flex items-center gap-6 text-[14px]">
          <Link href="/login" className="text-ink2 hover:text-ink">Sign in</Link>
          <Link href="/signup" className="rounded-xl bg-accent px-4 py-2 text-white">Create a workspace</Link>
        </nav>
      </header>
      <section className="mt-20 max-w-[38rem]">
        <h1 className="text-[40px] font-medium leading-[1.08] tracking-tight lg:text-[52px]">Bring leads from your connected sources into one workspace.</h1>
        <p className="mt-5 text-[17px] leading-relaxed text-ink2">Connect supported forms, sheets, Meta lead forms or WhatsApp sources and review the records they deliver in one inbox, with source details where the provider supplies them.</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/signup" className="rounded-xl bg-accent px-5 py-3 text-[15px] text-white">Create workspace</Link>
          <Link href="/login" className="rounded-xl border border-line px-5 py-3 text-[15px] text-ink">I have an account</Link>
        </div>
      </section>
      <section className="mt-20 border-t border-line pt-10">
        <h2 className="text-[15px] uppercase tracking-wide text-ink3">Sources</h2>
        <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2">
          {rows.map(([name, blurb]) => <div key={name}><p className="text-[16px] font-medium">{name}</p><p className="mt-1 text-[14px] leading-relaxed text-ink2">{blurb}</p></div>)}
        </div>
      </section>
      <footer className="mt-20 border-t border-line pt-6 text-[13px] text-ink3"><p className="flex flex-wrap items-center gap-4">LEads · Lead workspace <Link href="/signup" className="underline">Create a workspace</Link><Link href="/terms" className="underline">Terms</Link><Link href="/privacy" className="underline">Privacy</Link></p></footer>
    </main>
  )
}
