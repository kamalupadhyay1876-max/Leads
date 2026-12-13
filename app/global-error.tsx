'use client'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif', background: '#f6f7f5', color: '#17211d', padding: 'clamp(1.5rem, 6vw, 5rem)' }}>
        <main style={{ maxWidth: 520, margin: '10vh auto', padding: '2rem', border: '1px solid #e4eae5', borderRadius: 20, background: '#fff', boxShadow: '0 12px 36px rgba(16,24,20,.08)' }}>
          <p style={{ color: '#176b4b', fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase' }}>LEads · Service error</p>
          <h1 style={{ marginTop: 12, fontSize: 28, lineHeight: 1.15, fontWeight: 800, letterSpacing: '-.04em' }}>LEads could not start.</h1>
          <p style={{ marginTop: 12, fontSize: 14, lineHeight: 1.7, color: '#53615a' }}>The application shell failed to load. Check the service health endpoint and server logs, then try again.</p>
          <a href="/api/health" style={{ display: 'inline-block', marginTop: 18, color: '#176b4b', fontSize: 13, textDecoration: 'underline' }}>/api/health</a>
          <div><button onClick={reset} style={{ marginTop: 22, background: '#176b4b', color: '#fff', border: 0, borderRadius: 12, padding: '12px 18px', fontSize: 14, fontWeight: 700 }}>Try again</button></div>
        </main>
      </body>
    </html>
  )
}
