import { one, q } from '@/lib/db'
import { encryptionReady, open, seal } from '@/lib/crypto'

export const APP_SECRET_KEYS = [
  'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET',
  'META_APP_ID', 'META_APP_SECRET',
  'WHATSAPP_VERIFY_TOKEN',
  'RESEND_API_KEY', 'MAIL_FROM',
  'REDIS_URL', 'REDIS_TOKEN',
] as const
export type AppSecretKey = typeof APP_SECRET_KEYS[number]

const g = globalThis as typeof globalThis & { __leadsAppSecretsTable?: Promise<void> }

async function ensureTable() {
  if (!g.__leadsAppSecretsTable) {
    g.__leadsAppSecretsTable = q(`
      create table if not exists app_secrets (
        key text primary key,
        secret_sealed text not null,
        secret_hint text not null default '',
        updated_at timestamptz not null default now()
      );
      alter table app_secrets enable row level security;
      revoke all privileges on table app_secrets from anon, authenticated;
    `).then(() => undefined).catch((error) => {
      g.__leadsAppSecretsTable = undefined
      throw error
    })
  }
  await g.__leadsAppSecretsTable
}

export async function getAppSecret(key: AppSecretKey): Promise<string | null> {
  try {
    await ensureTable()
    const row = await one<{ secret_sealed: string }>('select secret_sealed from app_secrets where key = $1', [key])
    return row ? open(row.secret_sealed, `leads-app-secret|${key}`) : null
  } catch {
    return null
  }
}

export async function saveAppSecret(key: AppSecretKey, value: string) {
  if (!encryptionReady()) throw new Error('Server encryption key is not configured.')
  await ensureTable()
  const sealed = seal(value, `leads-app-secret|${key}`)
  const hint = value.length >= 4 ? `••••${value.slice(-4)}` : '••••'
  await q(`insert into app_secrets (key, secret_sealed, secret_hint) values ($1,$2,$3)
    on conflict (key) do update set secret_sealed = excluded.secret_sealed, secret_hint = excluded.secret_hint, updated_at = now()`,
    [key, sealed, hint])
}

export async function deleteAppSecret(key: AppSecretKey) {
  await ensureTable()
  await q('delete from app_secrets where key = $1', [key])
}

export async function listAppSecrets() {
  await ensureTable()
  return q<{ key: string; secret_hint: string; updated_at: string }>(
    'select key, secret_hint, updated_at from app_secrets order by key',
  )
}
