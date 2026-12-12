import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Terms', description: 'What LEads does, what it does not, and the limits of the service.' }

const sections = [
  ['What this service does', 'It receives lead data from sources you connect, stores it in your workspace, and shows it to you. It does not contact your customers, run advertising, or make promises on your behalf.'],
  ['Your data, your database', 'You point LEads at your own Postgres instance. You are the data controller for the leads inside it. If the database is unavailable, the service says so rather than pretending to save.'],
  ['Accounts and access', 'You are responsible for who you invite and what role you give them. Removing a person deletes their sessions immediately.'],
  ['Limits', 'No service is perfect. The rate limits, the audit log and the backup you configure are described in the documentation; anything not described there does not exist.'],
  ['Ending it', 'You can export every lead as CSV at any time. Deleting the workspace deletes the rows; your database backup is yours to manage.'],
  ['No warranty on fitness', 'This is software you deploy and operate. There is no guarantee of uptime beyond what your host provides.'],
]

export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-6 py-16">
      <Link href="/" className="text-[13px] text-ink3 hover:text-ink">LEads</Link>
      <h1 className="mt-4 text-[30px] font-medium tracking-tight">Terms</h1>
      <div className="mt-10 space-y-8">
        {sections.map(([title, body]) => (
          <section key={title}>
            <h2 className="text-[15px] font-medium">{title}</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink2">{body}</p>
          </section>
        ))}
      </div>
    </main>
  )
}
