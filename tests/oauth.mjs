import assert from 'node:assert/strict'
import { exchangeOAuthCode } from './.oauth.mjs'

const originalFetch = globalThis.fetch
let captured
globalThis.fetch = async (input, init = {}) => {
  captured = { url: new URL(String(input)), init }
  return new Response(JSON.stringify({ access_token: 'access-token', refresh_token: 'refresh-token', expires_in: 3600 }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })
}

try {
  const google = await exchangeOAuthCode({
    provider: 'google', tokenUrl: 'https://oauth2.googleapis.com/token',
    clientId: 'google-client-id', clientSecret: 'google-client-secret',
    redirectUri: 'https://app.example/api/oauth/google', code: 'single-use-code',
  })
  assert.equal(captured.init.method, 'POST')
  assert.equal(captured.init.headers['Content-Type'], 'application/x-www-form-urlencoded')
  assert.equal(captured.url.search, '')
  const googleBody = new URLSearchParams(String(captured.init.body))
  assert.equal(googleBody.get('client_secret'), 'google-client-secret')
  assert.equal(googleBody.get('code'), 'single-use-code')
  assert.equal(google.accessToken, 'access-token')

  const meta = await exchangeOAuthCode({
    provider: 'meta', tokenUrl: 'https://graph.facebook.com/v20.0/oauth/access_token',
    clientId: 'meta-client-id', clientSecret: 'meta-client-secret',
    redirectUri: 'https://app.example/api/oauth/meta_lead_ads', code: 'meta-code',
  })
  assert.equal(captured.init.method, 'GET')
  assert.equal(captured.url.searchParams.get('client_secret'), 'meta-client-secret')
  assert.equal(meta.refreshToken, 'refresh-token')

  globalThis.fetch = async () => new Response(JSON.stringify({ expires_in: 3600 }), { status: 200 })
  await assert.rejects(() => exchangeOAuthCode({
    provider: 'google', tokenUrl: 'https://oauth2.googleapis.com/token',
    clientId: 'id', clientSecret: 'secret', redirectUri: 'https://app.example/callback', code: 'code',
  }), /valid access token/)

  globalThis.fetch = async () => new Response('not-json', { status: 200 })
  await assert.rejects(() => exchangeOAuthCode({
    provider: 'google', tokenUrl: 'https://oauth2.googleapis.com/token',
    clientId: 'id', clientSecret: 'secret', redirectUri: 'https://app.example/callback', code: 'code',
  }), /invalid response/)
  console.log('OAuth exchange tests: 4 passed')
} finally {
  globalThis.fetch = originalFetch
}
