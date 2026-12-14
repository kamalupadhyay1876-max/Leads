'use client'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'ui-sans-serif, system-ui, sans-serif', background: '#FBFAF7', color: '#14161A', padding: '4rem 1.5rem' }}>
        <h1 style={{ fontSize: 22, fontWeight: 500 }}>LEads could not start</h1>
        <p style={{ marginTop: 8, fontSize: 14, color: '#4A4F57', maxWidth: 420 }}>
          This is the outermost boundary, so the app shell itself failed. Check <code>/api/health</code> and the server logs.
        </p>
        <button onClick={reset} style={{ marginTop: 20, background: '#1B4D3E', color: '#fff', border: 0, borderRadius: 10, padding: '10px 16px', fontSize: 14 }}>
          Try again
        </button>
      </body>
    </html>
  )
}
