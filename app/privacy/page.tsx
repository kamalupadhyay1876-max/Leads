import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy', description: 'What LEads stores, who can see it, and how to have it removed.' }

const sections = [
  ['What we store', 'Your name, email and a password hash (scrypt, never the password). Lead records you import or receive: names, phone numbers, emails, values, notes and the payload each source sent.'],
  ['Who can see it', 'Only the people in your workspace. Every query is scoped to your workspace id, taken from your session — never from the request.'],
  ['Connector credentials', 'OAuth tokens are encrypted with AES-256-GCM and bound to the workspace and connector row they belong to. They are never returned by any API.'],
  ['Where it lives', 'In the Postgres database you point us at, and nowhere else. No analytics, no third-party pixels, no session recording.'],
  ['Deleting it', 'Delete a lead, a connector or your whole workspace from the dashboard. Removing a member deletes their sessions immediately.'],
  ['Contact', 'Write to the address on your invoice. We answer within two working days.'],
]

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-6 py-16">
      <Link href="/" className="text-[13px] text-ink3 hover:text-ink">LEads</Link>
      <h1 className="mt-4 text-[30px] font-medium tracking-tight">Privacy</h1>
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
