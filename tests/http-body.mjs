import assert from 'node:assert/strict'
import { z } from 'zod'
import { parseBody } from './.http.mjs'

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

console.log('PASS bounded JSON body parsing')
