import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: { default: 'LEads — every lead in one place', template: '%s · LEads' },
  description: 'Connect your forms, sheets, ads and WhatsApp. Every lead lands in one inbox with the source attached.',
  robots: { index: true, follow: true },
  icons: { icon: '/favicon.svg' },
}

export const viewport: Viewport = { themeColor: '#FBFAF7', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {process.env.NODE_ENV === 'production' ? <link rel="stylesheet" href="/leads.css" precedence="default" /> : null}
        {children}
      </body>
    </html>
  )
}
