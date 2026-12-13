import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Privacy', description: 'How LEads handles workspace, lead and messaging data.' }

const sections = [
  ['Information processed', 'LEads may process account and workspace details, lead contact information, notes, pipeline activity, connected-channel identifiers, customer messages, assistant instructions and FAQs, delivery events, support requests, and payment references submitted by users. Do not upload information you are not authorised to share.'],
  ['Workspace access', 'Workspace data is intended to be available only to authenticated members with the appropriate workspace role. Access controls are enforced by the application and database queries. Do not share login credentials, invitation links, API keys or webhook URLs.'],
  ['Connected services and messages', 'If an administrator connects WhatsApp or Instagram and activates an assistant, relevant message content and account identifiers are processed to receive, route and respond to eligible conversations. Meta platform terms and permissions also apply. Disconnecting a channel stops future use of its stored connection, but does not necessarily erase historical conversation records.'],
  ['AI processing', 'If the platform operator enables an AI provider, selected message context, business instructions and relevant FAQ content may be sent to that provider to generate a suggested or automated reply. Do not submit passwords, payment card data, government identifiers or sensitive personal information to an assistant. AI responses can be inaccurate and should be reviewed.'],
  ['Service providers and storage', 'The service uses hosting, database, email and connected messaging providers to operate the product. Data is stored in the infrastructure configured by the service operator. Provider-specific terms, locations and retention policies may apply.'],
  ['Security', 'The application uses authentication, workspace-scoped access checks and encrypted storage for supported integration credentials. No internet service can guarantee absolute security. Keep devices, passwords and connected accounts secure, and report suspected unauthorised access promptly.'],
  ['Retention and requests', 'Records are retained as needed to provide the service, meet operational requirements and comply with applicable law. Lead CSV export is available in the workspace. Full workspace export and self-service account deletion are not currently guaranteed features; contact the service operator through the support channel provided for verified access, correction or deletion requests.'],
  ['Payments', 'For manual UPI subscriptions, the service may store the payer name, selected plan, amount and transaction reference submitted for review. A submitted UTR is not proof of bank credit; subscription approval is subject to independent verification.'],
]

export default function PrivacyPage() {
  return (
    <main className="public-doc mx-auto w-full max-w-[820px] px-5 py-10 sm:px-8 sm:py-16">
      <header className="flex items-center justify-between border-b border-line pb-5">
        <Link href="/" className="flex items-center gap-3 text-ink no-underline"><span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-base font-extrabold text-white">L</span><span className="text-lg font-extrabold tracking-tight">LEads</span></Link>
        <Link href="/help" className="text-sm font-medium text-ink2 hover:text-accent">Help centre</Link>
      </header>
      <div className="pb-8 pt-10">
        <p className="muted-label">Legal · Data practices</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-[-.05em]">Privacy policy</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-ink2">This page describes the main categories of information processed by LEads. The service operator should review and complete it for the actual deployment, providers, legal entity and applicable jurisdiction before public launch.</p>
      </div>
      <div className="surface-card divide-y divide-line px-5 sm:px-7">
        {sections.map(([title, body], index) => <section key={title} className="py-6"><p className="text-[11px] font-bold tracking-[.12em] text-accent">0{index + 1}</p><h2 className="mt-2 text-base font-bold">{title}</h2><p className="mt-2 text-sm leading-7 text-ink2">{body}</p></section>)}
      </div>
      <footer className="flex flex-wrap justify-between gap-3 pt-7 text-xs text-ink3"><span>© {new Date().getFullYear()} LEads</span><span><Link href="/terms" className="underline">Terms</Link> · <Link href="/login" className="underline">Sign in</Link></span></footer>
    </main>
  )
}
