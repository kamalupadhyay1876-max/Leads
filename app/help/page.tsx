import type { Metadata } from 'next'
import Link from 'next/link'

export async function generateMetadata(): Promise<Metadata> {
  const base = new URL(process.env.APP_URL ?? 'http://localhost:3000')
  return {
    title: { absolute: 'Getting started · LEads' },
    description: 'Connect a source, and every lead lands in one inbox with the source attached.',
    robots: { index: true, follow: true },
    alternates: { canonical: new URL('/help', base).toString() },
  }
}

const steps = [
  { title: '1. Create a workspace', body: 'One workspace per business. The address is the slug you will see in the URL; it can be changed later.' },
  { title: '2. Connect a source', body: 'Webhook, CSV and manual entry work with no third-party setup. Create a webhook and the intake URL is live in that second.' },
  { title: '3. Send a test lead', body: 'On the connector, press "Send a test lead". It posts to the connector\'s own public URL, so what you test is exactly what a real form will do.' },
  { title: '4. Work the pipeline', body: 'Move a lead forward with the arrow on the board. Marking one lost asks for the reason, because a pipeline without reasons is guesswork.' },
  { title: '5. Read the reports', body: 'Where leads stop, which source actually pays, how fast you replied, and who has gone quiet for a week.' },
]

export default function HelpPage() {
  return (
    <main className="mx-auto w-full max-w-[760px] px-6 py-16">
      <Link href="/" className="text-[13px] text-ink3 hover:text-ink">LEads</Link>
      <h1 className="mt-4 text-[32px] font-medium tracking-tight">Getting started</h1>
      <p className="mt-3 text-[16px] leading-relaxed text-ink2">
        The whole product is one idea: every lead in one place, with the source attached. Five steps to get there.
      </p>

      <ol className="mt-10 space-y-8">
        {steps.map((step) => (
          <li key={step.title}>
            <p className="text-[16px] font-medium">{step.title}</p>
            <p className="mt-1 text-[14px] leading-relaxed text-ink2">{step.body}</p>
          </li>
        ))}
      </ol>

      <section className="mt-12 border-t border-line pt-8">
        <h2 className="text-[15px] font-medium">Posting a lead from your own site</h2>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-surface p-4 font-mono text-[12px] leading-relaxed text-ink2">{`curl -X POST https://your-app/api/hooks/<key> \\
  -H 'Content-Type: application/json' \\
  -d '{"name":"Ravi Sharma","phone":"+919812345678","email":"ravi@example.com","value":45000}'`}</pre>
        <p className="mt-3 text-[13px] leading-relaxed text-ink2">
          Recognised keys: name, phone, email, company, value, message, and an id for dedupe. Anything else is kept
          in the payload so nothing is lost. The URL is the credential — treat it like a password.
        </p>
      </section>

      <section className="mt-10 border-t border-line pt-8">
        <h2 className="text-[15px] font-medium">What it will not do</h2>
        <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-ink2">
          <li>It does not message your customers, run ads, or invent a price.</li>
          <li>It does not share your leads with another workspace. Every query is scoped to your workspace id.</li>
          <li>It does not keep working without a database. Without one it says so instead of pretending.</li>
        </ul>
      </section>

      <p className="mt-10 text-[13px] text-ink3">
        <Link href="/signup" className="underline">Create a workspace</Link> · <Link href="/login" className="underline">Sign in</Link>
      </p>
    </main>
  )
}
