import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Terms', description: 'Terms for using the LEads workspace and automation service.' }

const sections = [
  ['Using the service', 'LEads provides tools to receive and organise enquiries, manage a sales pipeline, connect supported services and configure customer-message assistants. Features may vary by plan, deployment and provider availability.'],
  ['Your account and workspace', 'You are responsible for keeping account credentials confidential, maintaining accurate workspace details and ensuring that each invited person has an appropriate role. You are responsible for activity performed through your account.'],
  ['Your data and permissions', 'You must have the rights and permissions needed to upload lead data, contact customers, connect business accounts and use any automation. You must provide notices and obtain consents required by applicable law and by the services you connect.'],
  ['Automated messaging and AI', 'An assistant may send replies only after an authorised workspace administrator configures and activates it and the connected provider permits the message. AI output may be incomplete or incorrect. You remain responsible for reviewing business instructions, FAQs, customer communications, opt-outs, escalations and applicable messaging windows. Do not use the service for emergencies, medical diagnosis, unlawful discrimination, deceptive claims or high-stakes automated decisions.'],
  ['Third-party platforms', 'WhatsApp, Instagram, email, AI and hosting services are provided by third parties and may change their APIs, permissions, fees, policies or availability. Your use of those services is also governed by their own terms. LEads cannot guarantee that a third-party connection will remain available.'],
  ['Subscriptions and UPI', 'Plan features and prices are shown in the product. Where manual UPI payment is offered, you must submit an accurate transaction reference. A submitted UTR does not itself confirm payment; access is activated only after the merchant independently verifies the bank credit.'],
  ['Acceptable use', 'Do not use LEads to send spam, violate privacy or messaging laws, impersonate another business, distribute malware, collect credentials or process data you are not authorised to use. The service operator may restrict access where reasonably necessary to protect users, providers or the service.'],
  ['Availability and limitations', 'The service is provided subject to the availability of its hosting, database and third-party providers. No particular uptime, lead volume, conversion rate, business result or uninterrupted integration is guaranteed. Keep appropriate backups of business-critical information.'],
  ['Ending access and data requests', 'You may stop using the service and disconnect integrations from the available controls. Full self-service workspace deletion is not currently guaranteed; contact the service operator through the support channel provided for account closure and data requests. Outstanding records may be retained where required for security, billing or legal purposes.'],
  ['Changes and governing terms', 'The service operator should complete the legal entity, contact details, governing law and dispute process for the actual business before public launch. Material changes to these terms should be communicated to affected users.'],
]

export default function TermsPage() {
  return (
    <main className="public-doc mx-auto w-full max-w-[820px] px-5 py-10 sm:px-8 sm:py-16">
      <header className="flex items-center justify-between border-b border-line pb-5">
        <Link href="/" className="flex items-center gap-3 text-ink no-underline"><span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-base font-extrabold text-white">L</span><span className="text-lg font-extrabold tracking-tight">LEads</span></Link>
        <Link href="/help" className="text-sm font-medium text-ink2 hover:text-accent">Help centre</Link>
      </header>
      <div className="pb-8 pt-10">
        <p className="muted-label">Legal · Service terms</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-[-.05em]">Terms of service</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-ink2">A plain-language overview of the service. The operator must add its legal identity, contact details and governing-law provisions before accepting public customers.</p>
      </div>
      <div className="surface-card divide-y divide-line px-5 sm:px-7">
        {sections.map(([title, body], index) => <section key={title} className="py-6"><p className="text-[11px] font-bold tracking-[.12em] text-accent">0{index + 1}</p><h2 className="mt-2 text-base font-bold">{title}</h2><p className="mt-2 text-sm leading-7 text-ink2">{body}</p></section>)}
      </div>
      <footer className="flex flex-wrap justify-between gap-3 pt-7 text-xs text-ink3"><span>© {new Date().getFullYear()} LEads</span><span><Link href="/privacy" className="underline">Privacy</Link> · <Link href="/login" className="underline">Sign in</Link></span></footer>
    </main>
  )
}
