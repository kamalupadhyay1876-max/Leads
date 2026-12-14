import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy', description: 'What LEads stores, who can see it, and how to have it removed.' }

const sections = [
  ['Data we store', 'Account details such as your name and email, a scrypt password hash, lead records you import or receive, workspace membership, audit events and connector configuration. Connector OAuth tokens are encrypted with AES-256-GCM.'],
  ['Workspace access', 'Workspace members access records according to their assigned role. Server-side routes scope data to the signed-in workspace. The service operator has infrastructure and database administration access and may access data when needed to operate, secure or support the service.'],
  ['Where it is processed', 'The hosted application runs on Railway. Workspace data is stored in the service operator’s Supabase-managed PostgreSQL database; customers do not connect or control their own database in this hosted deployment. Railway processes application and operational logs.'],
  ['Other providers', 'Resend email delivery and Upstash Redis are not currently configured. The Cloudflare R2 backup workflow is implemented but remains disabled until the operator configures it. When enabled, GitHub Actions processes a temporary public-schema database dump and stores the backup in a private R2 bucket.'],
  ['Analytics', 'No analytics pixels, advertising trackers or session-recording service are currently deployed.'],
  ['Deletion and retention', 'You can delete individual leads and connector credentials. Full workspace deletion is not currently self-service. Backup copies may remain until the configured retention period expires; the off-site backup workflow is not active yet.'],
  ['Contact and pilot status', 'This deployment is a controlled pilot and does not yet have a monitored privacy/support contact address. Do not submit real prospect or customer personal data until the operator publishes a contact channel, final retention terms and a data-processing agreement.'],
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
