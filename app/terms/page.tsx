import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Terms', description: 'What LEads does, what it does not, and the limits of the service.' }

const sections = [
  ['Service scope', 'The hosted LEads service receives lead data from sources you connect, stores it in the service operator’s workspace database and displays it to authorised workspace members. It does not contact your customers, run advertising or make promises on your behalf.'],
  ['Your data responsibilities', 'You decide what lead data to collect and are responsible for having a lawful basis, providing required notices and honoring applicable rights. The service operator processes workspace data to provide and secure LEads. Controller/processor terms and a data-processing agreement must be finalised before commercial onboarding.'],
  ['Storage and providers', 'The hosted application runs on Railway and workspace records are stored in the operator-managed Supabase PostgreSQL database. Resend email delivery and Upstash Redis are not currently configured. The private Cloudflare R2 backup workflow is not active until the operator configures its credentials and enables it.'],
  ['Accounts and access', 'You are responsible for invitations and role assignments. Workspace access is enforced by server-side authorization. Removing a member revokes their active sessions.'],
  ['Exports, deletion and backups', 'CSV lead export is available. Individual leads and connector credentials can be deleted. Full workspace deletion is not currently self-service. Off-site backups are not active yet, and a full restore drill has not been completed; do not treat this pilot as the sole copy of your data.'],
  ['Pilot availability', 'This is a controlled pilot with no uptime SLA. Availability depends on the service operator, Railway and Supabase infrastructure.'],
  ['Contact and launch conditions', 'A monitored support/privacy contact, complete deletion workflow, retention schedule and data-processing agreement must be published before public commercial onboarding. Do not submit highly sensitive or regulated data to this pilot.'],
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
