import { one, q } from './db'
import { open, seal } from './crypto'

/**
 * Provider credentials, entered in the app and stored encrypted.
 *
 * A value lives in exactly one of two places: the database (sealed, AAD-bound to the workspace and
 * the key) or the process environment (for hosts that prefer it). The database wins, so an owner can
 * rotate a key without a redeploy. Nothing here is ever returned in plaintext — the API sends a hint.
 */
export const PROVIDER_KEYS = [
  { key: 'GOOGLE_CLIENT_ID', label: 'Google client ID', group: 'Google Sheets', hint: 'ends in .apps.googleusercontent.com' },
  { key: 'GOOGLE_CLIENT_SECRET', label: 'Google client secret', group: 'Google Sheets', secret: true },
  { key: 'META_APP_ID', label: 'Meta app ID', group: 'Meta lead ads', hint: 'numeric' },
  { key: 'META_APP_SECRET', label: 'Meta app secret', group: 'Meta lead ads', secret: true },
  { key: 'WHATSAPP_VERIFY_TOKEN', label: 'WhatsApp verify token', group: 'WhatsApp', secret: true },
  { key: 'RESEND_API_KEY', label: 'Resend API key', group: 'Email', secret: true },
  { key: 'META_ACCESS_TOKEN', label: 'Meta access token (for sending)', group: 'WhatsApp', secret: true },
  { key: 'WHATSAPP_PHONE_NUMBER_ID', label: 'WhatsApp phone number id', group: 'WhatsApp' },
  { key: 'EXOTEL_SID', label: 'Exotel account SID', group: 'Calling' },
  { key: 'EXOTEL_TOKEN', label: 'Exotel token', group: 'Calling', secret: true },
  { key: 'EXOTEL_CALLER_ID', label: 'Exotel caller id', group: 'Calling', hint: 'the number shown to the customer' },
  { key: 'EXOTEL_FLOW_URL', label: 'Exotel flow / app URL', group: 'Calling' },
  { key: 'TWILIO_ACCOUNT_SID', label: 'Twilio account SID', group: 'Calling' },
  { key: 'TWILIO_AUTH_TOKEN', label: 'Twilio auth token', group: 'Calling', secret: true },
  { key: 'TWILIO_FROM', label: 'Twilio from number', group: 'Calling', hint: '+1...' },
  { key: 'VAPI_API_KEY', label: 'Vapi API key (AI voice agent)', group: 'Calling', secret: true },
  { key: 'VAPI_PHONE_NUMBER_ID', label: 'Vapi phone number id', group: 'Calling' },
  { key: 'SLACK_WEBHOOK_URL', label: 'Slack incoming webhook', group: 'Notifications', secret: true },
  { key: 'TELEGRAM_BOT_TOKEN', label: 'Telegram bot token', group: 'Notifications', secret: true },
  { key: 'TELEGRAM_CHAT_ID', label: 'Telegram chat id', group: 'Notifications' },
  { key: 'RAZORPAY_KEY_ID', label: 'Razorpay key id', group: 'Payments' },
  { key: 'RAZORPAY_KEY_SECRET', label: 'Razorpay key secret', group: 'Payments', secret: true },
  { key: 'OPENAI_API_KEY', label: 'OpenAI API key (for AI steps)', group: 'AI', secret: true },
  { key: 'OPENAI_MODEL', label: 'OpenAI model', group: 'AI', hint: 'defaults to gpt-4o-mini' },
] as const

export type ProviderKey = (typeof PROVIDER_KEYS)[number]['key']

const ZERO = '00000000-0000-0000-0000-000000000000'

/** The AAD ties a ciphertext to one workspace and one key: copied rows do not open. */
const aadFor = (workspaceId: string | null, key: string) => `${workspaceId ?? 'platform'}|${key}`

export async function setSetting(workspaceId: string | null, key: string, value: string, updatedBy: string | null) {
  const trimmed = value.trim()
  if (!trimmed) return
  const sealed = seal(trimmed, aadFor(workspaceId, key))
  const hint = trimmed.length <= 4 ? '••••' : `••••${trimmed.slice(-4)}`
  await q(
    `insert into app_settings (workspace_id, key, sealed_value, hint, updated_by, updated_at)
     values ($1,$2,$3,$4,$5, now())
     on conflict (workspace_id, key)
     do update set sealed_value = excluded.sealed_value, hint = excluded.hint, updated_by = excluded.updated_by, updated_at = now()`,
    [workspaceId ?? ZERO, key, sealed, hint, updatedBy],
  )
}

/** Decrypt only at the point of use. */
export async function getSetting(workspaceId: string | null, key: string): Promise<string | null> {
  const row = await one<{ sealed_value: string }>(
    `select sealed_value from app_settings where key = $1 and workspace_id = $2`,
    [key, workspaceId ?? ZERO],
  )
  if (!row) return null
  try {
    return open(row.sealed_value, aadFor(workspaceId, key))
  } catch {
    // a key rotation invalidates old envelopes; treat it as unset rather than crashing a request
    return null
  }
}

/** Database first, then the environment. */
export async function resolveCredential(workspaceId: string | null, key: string): Promise<string | null> {
  const stored = await getSetting(workspaceId, key).catch(() => null)
  return stored ?? process.env[key] ?? null
}

export async function listSettings(workspaceId: string) {
  const rows = await q<{ key: string; hint: string; updated_at: string }>(
    `select key, hint, updated_at from app_settings where workspace_id = $1 order by key`,
    [workspaceId],
  )
  const saved = new Map(rows.map((row) => [row.key, row]))
  return PROVIDER_KEYS.map((spec) => ({
    key: spec.key,
    label: spec.label,
    group: spec.group,
    secret: 'secret' in spec ? Boolean(spec.secret) : false,
    // never the value: where it came from, and the last four characters
    source: saved.has(spec.key) ? 'app' : process.env[spec.key] ? 'environment' : 'missing',
    hint: saved.get(spec.key)?.hint ?? (process.env[spec.key] ? 'set on the host' : ''),
    updatedAt: saved.get(spec.key)?.updated_at ?? null,
  }))
}

export async function deleteSetting(workspaceId: string, key: string) {
  await q(`delete from app_settings where workspace_id = $1 and key = $2`, [workspaceId, key])
}

/* ── the first-owner lock ─────────────────────────────────────────────── */

export async function registrationLocked(): Promise<boolean> {
  const row = await one<{ value: string }>(`select value from platform_settings where key = 'registration_locked'`)
  return row?.value === 'true'
}

export async function lockRegistration() {
  await q(`insert into platform_settings (key, value) values ('registration_locked','true') on conflict (key) do update set value = 'true', updated_at = now()`)
}
