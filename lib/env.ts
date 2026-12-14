/**
 * Fail fast and say what is missing. A production app that boots with half its configuration
 * and breaks on the first request is worse than one that refuses to start.
 */
type Check = { key: string; required: boolean; note: string; validate?: (value: string) => string | null }

const checks: Check[] = [
  {
    key: 'ENCRYPTION_KEY',
    required: true,
    note: '32 random bytes, base64 — generate with: openssl rand -base64 32',
    validate: (value) => {
      const bytes = Buffer.from(value, 'base64')
      if (bytes.length === 32) return null
      if (value.length >= 32) return null // a passphrase is hashed to 32 bytes
      return 'too short: give 32 bytes of base64, or a passphrase of at least 32 characters'
    },
  },
  { key: 'APP_URL', required: false, note: 'public origin, used for OAuth redirects and reset links' },
]

export function envProblems(): { key: string; problem: string }[] {
  const problems: { key: string; problem: string }[] = []
  const dbKey = process.env.DATABASE_URL_LEAST_PRIVILEGE ? 'DATABASE_URL_LEAST_PRIVILEGE' : 'DATABASE_URL'
  const dbValue = process.env[dbKey]
  if (!dbValue) problems.push({ key: dbKey, problem: 'missing — Postgres connection string' })
  else if (!/^postgres(ql)?:\\/\\//.test(dbValue)) problems.push({ key: dbKey, problem: 'must start with postgres:// or postgresql://' })
  for (const check of checks) {
    const value = process.env[check.key]
    if (!value) {
      if (check.required) problems.push({ key: check.key, problem: `missing — ${check.note}` })
      continue
    }
    const invalid = check.validate?.(value)
    if (invalid) problems.push({ key: check.key, problem: invalid })
  }
  return problems
}

/** Throws on the first request if the configuration cannot work. */
export function assertEnv() {
  const problems = envProblems()
  if (problems.length === 0) return
  const detail = problems.map((item) => `${item.key}: ${item.problem}`).join('\n')
  throw new Error(`LEads is not configured:\n${detail}`)
}

export const mailerConfigured = () => Boolean(process.env.MAIL_WEBHOOK_URL || process.env.RESEND_API_KEY)
