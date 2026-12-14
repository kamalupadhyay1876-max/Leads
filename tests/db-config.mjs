import assert from 'node:assert/strict'
import { buildPostgresConnectionOptions } from './.db-config.mjs'

const pem = '-----BEGIN CERTIFICATE-----\nTEST-ROOT\n-----END CERTIFICATE-----\n'
const encoded = Buffer.from(pem).toString('base64')
const config = buildPostgresConnectionOptions(
  'postgresql://postgres.example:encoded@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require&sslrootcert=old&options=-c%20lock_timeout%3D5000',
  encoded,
  true,
)
const parsed = new URL(config.connectionString)
assert.equal(parsed.searchParams.has('sslmode'), false)
assert.equal(parsed.searchParams.has('sslrootcert'), false)
assert.equal(parsed.searchParams.get('options'), '-c lock_timeout=5000')
assert.equal(config.ssl.rejectUnauthorized, true)
assert.equal(config.ssl.ca, pem)

assert.throws(
  () => buildPostgresConnectionOptions('postgres://postgres:pw@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres', undefined, true),
  /DATABASE_CA_CERT_BASE64 is required/,
)
assert.throws(
  () => buildPostgresConnectionOptions('postgres://postgres:pw@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres', 'not-a-cert', true),
  /not a valid PEM certificate/,
)
const local = buildPostgresConnectionOptions('postgres://postgres:pw@localhost:5432/postgres', undefined, true)
assert.equal(local.ssl, undefined)
console.log('PASS verified PostgreSQL TLS configuration and Supabase CA handling')
