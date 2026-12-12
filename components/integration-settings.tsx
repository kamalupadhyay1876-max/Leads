'use client'

import { useEffect, useState } from 'react'

const fields = [
  { key: 'GOOGLE_CLIENT_ID', label: 'Google OAuth Client ID', group: 'Google Sheets' },
  { key: 'GOOGLE_CLIENT_SECRET', label: 'Google OAuth Client Secret', group: 'Google Sheets' },
  { key: 'META_APP_ID', label: 'Meta App ID', group: 'Meta Lead Ads / WhatsApp' },
  { key: 'META_APP_SECRET', label: 'Meta App Secret', group: 'Meta Lead Ads / WhatsApp' },
  { key: 'WHATSAPP_VERIFY_TOKEN', label: 'WhatsApp Verify Token', group: 'Meta Lead Ads / WhatsApp' },
  { key: 'RESEND_API_KEY', label: 'Resend API Key', group: 'Email' },
  { key: 'MAIL_FROM', label: 'Verified sender address', group: 'Email' },
  { key: 'REDIS_URL', label: 'Upstash Redis REST URL', group: 'Global rate limiting' },
  { key: 'REDIS_TOKEN', label: 'Upstash Redis REST Token', group: 'Global rate limiting' },
] as const

type Credential = { key: string; configured: boolean; hint: string; updatedAt: string | null; source: string }

export function IntegrationSettings() {
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [encryptionReady, setEncryptionReady] = useState(false)

  const load = async () => {
    const response = await fetch('/api/admin/integrations', { cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    if (response.ok) { setCredentials(data.credentials ?? []); setEncryptionReady(Boolean(data.encryptionReady)) }
  }
  useEffect(() => { void load() }, [])

  const save = async (key: string) => {
    setBusy(key); setMessage('')
    const response = await fetch('/api/admin/integrations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, value: values[key] ?? '' }),
    })
    const data = await response.json().catch(() => ({}))
    setBusy(null); setMessage(response.ok ? data.note : data?.error?.message ?? 'Could not save credential.')
    if (response.ok) { setValues((old) => ({ ...old, [key]: '' })); await load() }
  }

  const revoke = async (key: string) => {
    if (!window.confirm(`Remove the saved ${key} credential?`)) return
    setBusy(key); setMessage('')
    const response = await fetch(`/api/admin/integrations?key=${encodeURIComponent(key)}`, { method: 'DELETE' })
    const data = await response.json().catch(() => ({}))
    setBusy(null); setMessage(response.ok ? 'Credential revoked.' : data?.error?.message ?? 'Could not revoke credential.')
    if (response.ok) await load()
  }

  const groups = [...new Set(fields.map((field) => field.group))]
  return (
    <section className="mt-8 border-t border-line pt-6">
      <h2 className="text-[16px] font-medium">Integrations &amp; security</h2>
      <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink2">Save provider credentials inside LEads. Values are encrypted with the server's existing AES-256-GCM key and are never returned to the browser after saving.</p>
      {!encryptionReady && <p className="mt-3 rounded-lg border border-danger/30 px-3 py-2 text-[13px] text-danger">Credential storage is disabled because the server encryption key is unavailable.</p>}
      {groups.map((group) => (
        <div key={group} className="mt-6">
          <h3 className="text-[13px] font-medium">{group}</h3>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {fields.filter((field) => field.group === group).map((field) => {
              const saved = credentials.find((item) => item.key === field.key)
              return (
                <div key={field.key} className="rounded-xl border border-line p-3">
                  <label className="block text-[12px] text-ink2" htmlFor={field.key}>{field.label}</label>
                  <input id={field.key} type="password" autoComplete="off" value={values[field.key] ?? ''} onChange={(event) => setValues((old) => ({ ...old, [field.key]: event.target.value }))} placeholder={saved?.configured ? saved.hint || 'Configured — enter to replace' : 'Enter credential'} className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px]" />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-ink3">{saved?.configured ? saved.source === 'app' ? 'Encrypted in LEads' : 'Set on server' : 'Not configured'}</span>
                    <div className="flex gap-3">
                      {saved?.source === 'app' && <button type="button" disabled={busy === field.key} onClick={() => void revoke(field.key)} className="text-[12px] text-danger">Revoke</button>}
                      <button type="button" disabled={!encryptionReady || busy === field.key || !(values[field.key] ?? '').trim()} onClick={() => void save(field.key)} className="text-[12px] text-accent disabled:opacity-40">{busy === field.key ? 'Saving…' : saved?.configured ? 'Replace' : 'Save'}</button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
      {message && <p className="mt-4 text-[12px] text-ink2">{message}</p>}
      <p className="mt-4 text-[11px] leading-relaxed text-ink3">You still need to create these credentials in your Google, Meta, Resend or Upstash account. Redis uses the Upstash HTTPS REST endpoint. The existing server encryption key remains the root key; keep it backed up and private.</p>
    </section>
  )
}
