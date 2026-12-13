import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Help centre', description: 'Learn how to set up your LEads workspace, pipeline and automations.' }

const steps = [
  { title: 'Create your workspace', body: 'Register your business, verify your email and complete the owner setup. Keep your login and recovery details private.' },
  { title: 'Bring your leads in', body: 'Add a lead manually, import a CSV or connect an available source. Send a test event before putting a connector on your live website.' },
  { title: 'Work from the inbox', body: 'Search and filter enquiries, open a lead to review its details, add notes and move it through the pipeline as the conversation progresses.' },
  { title: 'Understand performance', body: 'Use reports to review lead sources and pipeline movement. Treat the numbers as operational records, not a guarantee of future conversions.' },
  { title: 'Prepare an assistant', body: 'Choose a business template, verify your business profile and add accurate FAQs. Preview replies before connecting a live channel.' },
  { title: 'Connect WhatsApp or Instagram', body: 'An administrator must complete the official Meta connection flow and configure the platform webhook. Provider review, permissions and business eligibility may be required.' },
  { title: 'Test before activation', body: 'Send a real test message and confirm that the signed webhook reaches the correct workspace. Activate only after the channel, business details and FAQ readiness checks pass.' },
  { title: 'Keep a human in control', body: 'Monitor conversations, take over when needed and honour customer opt-outs. An unknown question should be escalated rather than answered with invented business facts.' },
]

export default function HelpPage() {
  return (
    <main className="public-doc mx-auto w-full max-w-[900px] px-5 py-10 sm:px-8 sm:py-16">
      <header className="flex items-center justify-between border-b border-line pb-5">
        <Link href="/" className="flex items-center gap-3 text-ink no-underline"><span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-base font-extrabold text-white">L</span><span className="text-lg font-extrabold tracking-tight">LEads</span></Link>
        <div className="flex items-center gap-4 text-sm"><Link href="/privacy" className="text-ink2 hover:text-accent">Privacy</Link><Link href="/login" className="font-semibold text-accent">Sign in</Link></div>
      </header>
      <section className="pb-9 pt-10">
        <p className="muted-label">Help centre · First steps</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-[-.05em]">Get your workspace ready.</h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-ink2">A practical path from the first enquiry to a tested, human-supervised customer assistant.</p>
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        {steps.map((step, index) => <article key={step.title} className="surface-card p-5 sm:p-6"><div className="flex items-center justify-between"><span className="text-xs font-bold tracking-[.12em] text-accent">STEP 0{index + 1}</span><span className="h-2 w-2 rounded-full bg-accentSoft" /></div><h2 className="mt-4 text-base font-bold">{step.title}</h2><p className="mt-2 text-sm leading-6 text-ink2">{step.body}</p></article>)}
      </div>
      <section className="mt-8 rounded-2xl border border-[#d9e9df] bg-[#edf6f0] p-5 sm:p-6">
        <p className="text-sm font-bold text-[#20563a]">Important before going live</p>
        <p className="mt-2 text-sm leading-6 text-[#41634e]">A saved draft is not a live bot. Live messaging requires valid Meta configuration, provider permissions, verified channel connections and successful end-to-end testing. Never rely on an assistant as the only customer-support channel.</p>
      </section>
      <footer className="flex flex-wrap justify-between gap-3 border-t border-line pt-6 mt-10 text-xs text-ink3"><span>© {new Date().getFullYear()} LEads</span><span><Link href="/terms" className="underline">Terms</Link> · <Link href="/privacy" className="underline">Privacy</Link></span></footer>
    </main>
  )
}
