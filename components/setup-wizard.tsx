'use client'

import Link from 'next/link'
import { useState } from 'react'

/**
 * Seven steps, and every one of them explains the thing before asking for it. A first-time owner
 * should finish this knowing what a webhook is, where their Meta app id lives, and what will happen
 * the moment a lead arrives — not just having filled in a form.
 */
const PACKS = [
  { id: 'clinic', name: 'Clinic, dentist, physio', examples: 'Appointments, follow-ups, no-shows' },
  { id: 'salon', name: 'Salon, spa, studio', examples: 'Bookings, rebookings, no-shows' },
  { id: 'realestate', name: 'Property, interiors', examples: 'Site visits, budgets, follow-ups' },
  { id: 'coaching', name: 'Coaching, tuition, courses', examples: 'Admissions, batches, demos' },
  { id: 'food', name: 'Restaurant, cafe, bakery', examples: 'Tables, takeaway, parties' },
  { id: 'fitness', name: 'Gym, yoga, fitness', examples: 'Trials, memberships, renewals' },
  { id: 'services', name: 'Home services, repairs', examples: 'Jobs, quotes, callbacks' },
  { id: 'retail', name: 'Shop, boutique, D2C', examples: 'Orders, sizes, delivery' },
  { id: 'events', name: 'Photographer, events, travel', examples: 'Dates, quotes, availability' },
  { id: 'professional', name: 'CA, lawyer, insurance', examples: 'Consultations, documents' },
]

const SOURCES = [
  { id: 'whatsapp', label: 'WhatsApp messages', note: 'The bot answers, and every conversation becomes a lead' },
  { id: 'instagram', label: 'Instagram DMs', note: 'Same bot, same inbox' },
  { id: 'meta', label: 'Facebook / Instagram lead forms', note: 'Paid ads with an instant form' },
  { id: 'website', label: 'A form on my website', note: 'One URL you paste into your site' },
  { id: 'sheets', label: 'A Google Sheet', note: 'Rows added anywhere become leads' },
  { id: 'manual', label: 'Phone calls and walk-ins', note: 'Added by hand in ten seconds' },
]

const CHANNELS = [
  { id: 'app', label: 'In the app', note: 'The bell in the header. Always on.' },
  { id: 'slack', label: 'Slack', note: 'Optional: connect an incoming webhook URL' },
  { id: 'telegram', label: 'Telegram', note: 'Optional: connect a bot token and chat id' },
]

type Field = { key: string; label: string; secret?: boolean; help?: string }

const STEP_FIELDS: Record<number, Field[]> = {
  4: [
    { key: 'META_APP_ID', label: 'Meta app id', help: 'Meta for Developers → your app → Settings → Basic. It is a long number.' },
    { key: 'META_APP_SECRET', label: 'Meta app secret', secret: true, help: 'Same screen, under App secret. Click Show once and copy it.' },
    { key: 'WHATSAPP_VERIFY_TOKEN', label: 'Verify token (make one up)', secret: true, help: 'Any phrase you invent. Meta echoes it back once to prove the URL is yours.' },
    { key: 'META_ACCESS_TOKEN', label: 'Access token (to send messages)', secret: true, help: 'WhatsApp → API setup → temporary token, or a permanent one from a system user.' },
    { key: 'WHATSAPP_PHONE_NUMBER_ID', label: 'Phone number id', help: 'WhatsApp → API setup. This is an id, not the phone number itself.' },
  ],
  5: [
    { key: 'RAZORPAY_KEY_ID', label: 'Razorpay key id', help: 'Razorpay dashboard → Settings → API keys → Generate.' },
    { key: 'RAZORPAY_KEY_SECRET', label: 'Razorpay key secret', secret: true, help: 'Shown once when you generate it. Paste it here and it is encrypted.' },
  ],
  6: [
    { key: 'EXOTEL_SID', label: 'Exotel SID', help: 'Indian numbers. Exotel dashboard → your account.' },
    { key: 'EXOTEL_TOKEN', label: 'Exotel token', secret: true },
    { key: 'EXOTEL_CALLER_ID', label: 'Exotel caller id', help: 'The number the customer sees.' },
    { key: 'EXOTEL_FLOW_URL', label: 'Exotel flow URL', help: 'Where the call goes once connected.' },
    { key: 'TWILIO_ACCOUNT_SID', label: 'Twilio SID (alternative)', help: 'Use Twilio instead of Exotel if your numbers are outside India.' },
    { key: 'TWILIO_AUTH_TOKEN', label: 'Twilio auth token', secret: true },
    { key: 'TWILIO_FROM', label: 'Twilio from number', help: 'Starts with a country code, like +1415…' },
    { key: 'VAPI_API_KEY', label: 'Vapi API key (AI voice agent)', secret: true, help: 'An AI agent that runs the script itself.' },
    { key: 'VAPI_PHONE_NUMBER_ID', label: 'Vapi phone number id' },
  ],
}

const EXTRA_FIELDS: Record<string, Field> = {
  slack: { key: 'SLACK_WEBHOOK_URL', label: 'Slack webhook URL', secret: true },
  telegram: { key: 'TELEGRAM_BOT_TOKEN', label: 'Telegram bot token', secret: true },
  telegramChat: { key: 'TELEGRAM_CHAT_ID', label: 'Telegram chat ID', help: 'Use the chat ID from your Telegram bot conversation.' },
}

export function SetupWizard({ role }: { role: string }) {
  const [step, setStep] = useState(1)
  const [packId, setPackId] = useState('')
  const [sources, setSources] = useState<string[]>([])
  const [channels, setChannels] = useState<string[]>(['app'])
  const [values, setValues] = useState<Record<string, string>>({})
  const [botChannel, setBotChannel] = useState<'whatsapp' | 'instagram'>('whatsapp')
  const [busy, setBusy] = useState(false)
  const [setupError, setSetupError] = useState('')
  const [result, setResult] = useState<{ credentialsSaved?: string[]; automationsInstalled?: string[]; bot?: { status: string }; next?: string } | null>(null)

  const titles = ['', 'What kind of business?', 'How do leads reach you today?', 'Where should alerts go?',
    'WhatsApp and Instagram', 'Payments', 'Calling', 'Review and switch on']
  const intros = ['',
    'We set up the bot and the automations that matter for your trade. Everything can be changed later.',
    'All of these end in the same inbox. Tick what you already use — the Sources screen then shows you the exact URL or key for each one.',
    'The in-app notification bell is already on. Slack and Telegram are optional; leave them off if you want a zero-cost setup.',
    'This is what makes the bot answer. The app subscribes the webhook for you, so you will not be pasting URLs into Meta by hand.',
    'Optional. When a deal is won, a payment link goes out with the amount already filled in — no screenshot of a QR.',
    'Optional. Three providers, and the app uses whichever one you have credentials for.',
    'Review your choices. Activation depends on your workspace plan and the credentials your channels require.']

  const extraFields = channels.flatMap((c) => c === 'telegram' ? [EXTRA_FIELDS.telegram, EXTRA_FIELDS.telegramChat] : EXTRA_FIELDS[c] ? [EXTRA_FIELDS[c]] : [])
  const extraKeys = extraFields.map((item) => item.key)
  const stepKeys = step === 3 ? extraKeys : (STEP_FIELDS[step] ?? []).map((field) => field.key)
  const filled = Object.entries(values).filter(([, value]) => value?.trim()).length

  const finish = async () => {
    setBusy(true)
    setSetupError('')
    try {
      const response = await fetch('/api/setup', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ packId, credentials: values, channels, botChannel }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        setSetupError(body?.error?.message ?? 'Setup could not be completed. Please try again.')
        return
      }
      setResult(body)
      setStep(8)
    } catch {
      setSetupError('Network error. Your setup was not confirmed; check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const field = (item: Field) => (
    <div key={item.key}>
      <label className="grid grid-cols-1 gap-1 sm:grid-cols-12 sm:items-center sm:gap-3">
        <span className="text-[12px] text-ink2 sm:col-span-4">{item.label}</span>
        <input type={item.secret ? 'password' : 'text'} value={values[item.key] ?? ''}
          onChange={(event) => setValues({ ...values, [item.key]: event.target.value })}
          placeholder="paste, or leave blank"
          className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12px] outline-none focus:border-accent sm:col-span-8" />
      </label>
      {item.help && <p className="mt-1 text-[11px] leading-relaxed text-ink3 sm:ml-[33.33%]">{item.help}</p>}
    </div>
  )

  const next = (to: number) => (
    <div className="mt-7 flex items-center gap-4">
      {step > 1 && <button type="button" onClick={() => setStep(step - 1)} className="text-[13px] text-ink2">Back</button>}
      {to === 8 ? (
        <button type="button" disabled={busy || role === 'member'} onClick={() => void finish()}
          className="rounded-xl bg-ink px-5 py-2.5 text-[13px] text-canvas disabled:opacity-40">
          {busy ? 'Switching on…' : 'Switch it on'}
        </button>
      ) : (
        <button type="button" onClick={() => setStep(to)} className="rounded-xl bg-ink px-5 py-2.5 text-[13px] text-canvas">Continue</button>
      )}
      <span className="text-[11px] text-ink3">Step {step} of 7 · everything here is optional except the business type</span>
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-[880px] px-5 py-12 sm:px-8">
      <p className="text-[12px] uppercase tracking-[0.08em] text-ink3">Setup · step {step > 7 ? 7 : step} of 7</p>
      <h1 className="mt-2 text-[clamp(1.7rem,3.4vw,2.4rem)] leading-tight tracking-[-0.02em]">{titles[step] ?? 'Live'}</h1>
      <p className="mt-2 max-w-[48rem] text-[14px] leading-relaxed text-ink2">{intros[step]}</p>

      <div className="mt-4 flex gap-1">
        {[1, 2, 3, 4, 5, 6, 7].map((index) => (
          <span key={index} className={`h-px flex-1 transition-colors ${index <= step ? 'bg-ink' : 'bg-line'}`} />
        ))}
      </div>

      {step === 1 && (
        <>
          <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PACKS.map((pack) => (
              <button key={pack.id} type="button" onClick={() => setPackId(pack.id)}
                className={`rounded-xl border p-3 text-left transition-colors ${packId === pack.id ? 'border-ink bg-ink text-canvas' : 'border-line hover:border-ink/40'}`}>
                <p className="text-[13px]">{pack.name}</p>
                <p className={`mt-0.5 text-[11px] ${packId === pack.id ? 'text-canvas/70' : 'text-ink3'}`}>{pack.examples}</p>
              </button>
            ))}
          </div>
          <div className="mt-7 flex items-center gap-4">
            <button type="button" disabled={!packId} onClick={() => setStep(2)}
              className="rounded-xl bg-ink px-5 py-2.5 text-[13px] text-canvas disabled:opacity-40">Continue</button>
            <span className="text-[11px] text-ink3">Step 1 of 7</span>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <div className="mt-6 space-y-2">
            {SOURCES.map((item) => {
              const on = sources.includes(item.id)
              return (
                <button key={item.id} type="button"
                  onClick={() => setSources(on ? sources.filter((s) => s !== item.id) : [...sources, item.id])}
                  className={`flex w-full items-baseline justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${on ? 'border-ink' : 'border-line hover:border-ink/40'}`}>
                  <span className="text-[13px] text-ink">{item.label}</span>
                  <span className="text-right text-[11px] text-ink3">{on ? 'on' : item.note}</span>
                </button>
              )
            })}
          </div>
          {next(3)}
        </>
      )}

      {step === 3 && (
        <>
          <div className="mt-6 space-y-2">
            {CHANNELS.map((item) => {
              const on = channels.includes(item.id)
              const locked = item.id === 'app'
              return (
                <button key={item.id} type="button" disabled={locked}
                  onClick={() => setChannels(on ? channels.filter((c) => c !== item.id) : [...channels, item.id])}
                  className={`flex w-full items-baseline justify-between rounded-xl border p-3 text-left transition-colors ${on ? 'border-ink' : 'border-line hover:border-ink/40'}`}>
                  <span className="text-[13px] text-ink">{item.label}</span>
                  <span className="text-[11px] text-ink3">{on ? 'on' : item.note}</span>
                </button>
              )
            })}
          </div>
          {extraKeys.length > 0 && (
            <div className="mt-5 space-y-3 border-t border-line pt-5">
              {extraFields.map((item) => field(item))}
            </div>
          )}
          {next(4)}
        </>
      )}

      {(step === 4 || step === 5 || step === 6) && (
        <>
          {step === 4 && (
            <div className="mt-4 flex items-center gap-2 text-[12px] text-ink2">
              Which channel?
              {(['whatsapp', 'instagram'] as const).map((channel) => (
                <button key={channel} type="button" onClick={() => setBotChannel(channel)}
                  className={`rounded-full border px-3 py-1 capitalize ${botChannel === channel ? 'border-ink bg-ink text-canvas' : 'border-line'}`}>{channel}</button>
              ))}
            </div>
          )}
          <div className="mt-5 space-y-4">{stepKeys.map((key) => { const item = (STEP_FIELDS[step] ?? []).find((f) => f.key === key)!; return field(step === 4 && botChannel === 'instagram' ? (item.key === 'META_ACCESS_TOKEN' ? { ...item, label: 'Instagram / Meta access token', help: 'Use a Meta access token with the Instagram messaging permissions required by your app.' } : item.key === 'WHATSAPP_PHONE_NUMBER_ID' ? { ...item, label: 'WhatsApp phone number ID (WhatsApp only)', help: 'Not needed for Instagram. Leave blank when setting up Instagram.' } : item) : item) })}</div>
          {next(step + 1)}
        </>
      )}

      {step === 7 && (
        <>
          {setupError && <div role="alert" className="mt-5 rounded-xl border border-danger/30 bg-surface px-4 py-3 text-[13px] text-danger">{setupError} <Link href="/billing" className="underline underline-offset-4">View plans</Link></div>}
          <div className="mt-6 divide-y divide-line border-t border-line">
            <div className="py-3">
              <p className="text-[12px] text-ink">Business type</p>
              <p className="mt-0.5 text-[12px] text-ink2">{PACKS.find((p) => p.id === packId)?.name ?? 'not chosen'}</p>
            </div>
            <div className="py-3">
              <p className="text-[12px] text-ink">Lead sources</p>
              <p className="mt-0.5 text-[12px] text-ink2">{sources.length ? sources.join(', ') : 'none ticked — you can add them later'}</p>
            </div>
            <div className="py-3">
              <p className="text-[12px] text-ink">Alerts</p>
              <p className="mt-0.5 text-[12px] text-ink2">{channels.join(', ')}</p>
            </div>
            <div className="py-3">
              <p className="text-[12px] text-ink">Credentials filled</p>
              <p className="mt-0.5 text-[12px] text-ink2">{filled ? `${filled} entered — saved only after setup is accepted` : 'none — add credentials later in Settings'}</p>
            </div>
          </div>
          <p className="mt-4 max-w-[46rem] text-[13px] leading-relaxed text-ink2">
            Switching on installs the automations for your trade and attaches the bot. Anything missing stays clearly
            marked, and the Today screen will keep telling you what is left.
          </p>
          {next(8)}
        </>
      )}

      {step === 8 && result && (
        <>
          <p className="mt-3 text-[14px] leading-relaxed text-ink2">{result.next}</p>
          <div className="mt-6 divide-y divide-line border-t border-line">
            <div className="py-3">
              <p className="text-[12px] text-ink">Credentials saved</p>
              <p className="mt-0.5 text-[12px] text-ink2">{result.credentialsSaved?.length ? result.credentialsSaved.join(', ') : 'none yet'}</p>
            </div>
            <div className="py-3">
              <p className="text-[12px] text-ink">Automations installed</p>
              <p className="mt-0.5 text-[12px] text-ink2">{result.automationsInstalled?.length ? result.automationsInstalled.join(' · ') : 'No new automations were installed (they may already exist).'}</p>
            </div>
            <div className="py-3">
              <p className="text-[12px] text-ink">Bot</p>
              <p className="mt-0.5 text-[12px] text-ink2">{result.bot?.status?.replace(/_/g, ' ') ?? 'not set'}</p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-4 text-[13px]">
            <Link href="/app" className="rounded-full bg-ink px-5 py-2.5 text-canvas">Open Today</Link>
            <Link href="/automations" className="text-ink underline decoration-line underline-offset-4">See the automations</Link>
            <Link href="/bots" className="text-ink underline decoration-line underline-offset-4">Finish the bot</Link>
          </div>
        </>
      )}
    </div>
  )
}
