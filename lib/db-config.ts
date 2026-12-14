/**
 * Builds a verified TLS configuration for node-postgres.
 * Supabase uses a private Root 2021 CA, so Node needs that trust anchor explicitly.
 * SSL query parameters are removed because pg-connection-string can replace the
 * explicit SSL object when sslmode/sslrootcert are present in DATABASE_URL.
 */
export function buildPostgresConnectionOptions(
  rawUrl: string,
  caBase64: string | undefined,
  rejectUnauthorized = true,
) {
  const parsed = new URL(rawUrl)
  const host = parsed.hostname.toLowerCase()
  const socketHost = parsed.searchParams.get('host') ?? ''
  const local = /localhost|127\.0\.0\.1/.test(host) || socketHost.startsWith('/')

  const ca = caBase64?.trim()
    ? Buffer.from(caBase64.trim(), 'base64').toString('utf8')
    : undefined

  if (ca && (!ca.includes('-----BEGIN CERTIFICATE-----') || !ca.includes('-----END CERTIFICATE-----'))) {
    throw new Error('DATABASE_CA_CERT_BASE64 is not a valid PEM certificate.')
  }

  const isSupabase = host.endsWith('.pooler.supabase.com') || host.endsWith('.supabase.co')
  if (!local && rejectUnauthorized && isSupabase && !ca) {
    throw new Error('DATABASE_CA_CERT_BASE64 is required for verified Supabase PostgreSQL TLS.')
  }

  for (const key of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslpassword', 'sslcrl']) {
    parsed.searchParams.delete(key)
  }

  return {
    connectionString: parsed.toString(),
    ssl: local ? undefined : {
      rejectUnauthorized,
      ...(ca ? { ca } : {}),
    },
  }
}
