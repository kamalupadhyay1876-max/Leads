import type { Metadata, Viewport } from 'next'
import './globals.css'

// Nonce-based CSP requires dynamically rendered pages so Next can nonce its own scripts.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: { default: 'LEads — every lead in one place', template: '%s · LEads' },
  description: 'Connect your forms, sheets, ads and WhatsApp. Every lead lands in one inbox with the source attached.',
  robots: { index: true, follow: true },
}

export const viewport: Viewport = { themeColor: '#FBFAF7', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
