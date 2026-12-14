import assert from 'node:assert/strict'
import { z } from 'zod'
import { originOk, parseBody, safe } from './.http.mjs'

const schema = z.object({ value: z.string().max(1000) })
const valid = new Request('https://example.test/api', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ value: 'ok' }),
})
const validResult = await parseBody(valid, schema)
assert.equal(validResult.ok, true)

const oversized = new Request('https://example.test/api', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ value: 'x'.repeat(300_000) }),
})
const oversizedResult = await parseBody(oversized, schema)
assert.equal(oversizedResult.ok, false)
assert.equal(oversizedResult.response.status, 413)

const malformed = new Request('https://example.test/api', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: '{"value":',
})
const malformedResult = await parseBody(malformed, schema)
assert.equal(malformedResult.ok, false)
assert.equal(malformedResult.response.status, 400)


const originalAppUrl = process.env.APP_URL
process.env.APP_URL = 'https://crm.example.com'
const customDomainRequest = new Request('https://internal.railway.local/api/auth', {
  method: 'POST',
  headers: { origin: 'https://crm.example.com', host: 'internal.railway.local', 'x-forwarded-proto': 'http' },
})
assert.equal(originOk(customDomainRequest), true)
const wrongSchemeRequest = new Request('https://internal.railway.local/api/auth', {
  method: 'POST',
  headers: { origin: 'http://crm.example.com', host: 'internal.railway.local', 'x-forwarded-proto': 'http' },
})
assert.equal(originOk(wrongSchemeRequest), false)
process.env.APP_URL = originalAppUrl

const wrapped = safe(async () => { throw new Error('do not leak secret password') })
const wrappedResult = await wrapped()
assert.equal(wrappedResult.status, 500)
const wrappedBody = await wrappedResult.json()
assert.equal(wrappedBody.error.code, 'internal_error')
assert.equal(wrappedBody.error.message.includes('secret'), false)

console.log('PASS bounded JSON parsing, canonical origin validation and safe API errors')
