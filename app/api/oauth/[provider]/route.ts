import { cookies } from 'next/headers'
import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { authorizeUrlFor, specFor, type ConnectorKind } from '@/lib/connectors'
import { newToken, seal } from '@/lib/crypto'
import { tx } from '@/lib/db'
import { clientIp, fail, safe } from '@/lib/http'
import { limit } from '@/lib/ratelimit'
import { exchangeOAuthCode, type OAuthTokenResult } from '@/lib/oauth'

export const dynamic = 'force-dynamic'

const baseUrl = (req: Request) => (process.env.APP_URL ?? new URL(req.url).origin).replace(/\/+$/, '')

async function getOAuth(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  const spec = specFor(provider as ConnectorKind)
  if (!spec?.oauth) return fail(404, 'unknown_provider', 'That connector has no OAuth flow.')
  const oauthSpec = spec.oauth

  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in first.')

  const ip = clientIp(req)
  const gate = await limit(`oauth:${ip}`, 20, 10 * 60 * 1000)
  if (!gate.ok) return fail(429, 'rate_limited', 'Too many connector authorization attempts. Try again later.')

  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const providerError = url.searchParams.get('error')
  if (providerError) {
    const jar = await cookies()
    jar.delete('leads_oauth')
    jar.delete('leads_oauth_label')
    return fail(400, 'oauth_denied', 'The provider authorization was cancelled or denied. Start again when ready.')
  }
  if (code && code.length > 4096) return fail(400, 'bad_code', 'The provider authorization response was invalid.')
  const redirectUri = `${baseUrl(req)}/api/oauth/${provider}`

  /* ── step 1: start. Mint a state, keep it in an httpOnly cookie, redirect. ── */
  if (!code) {
    const clientId = oauthSpec.provider === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.META_APP_ID
    if (!clientId) return fail(409, 'needs_credentials', `${oauthSpec.env.join(' and ')} are not set on the server.`)

    const nonce = newToken()
    const label = url.searchParams.get('label') ?? spec.name
    const jar = await cookies()
    jar.set({ name: 'leads_oauth', value: `${provider}:${nonce}`, httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 600 })
    jar.set({ name: 'leads_oauth_label', value: label.slice(0, 60), httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 600 })
    return Response.redirect(authorizeUrlFor(spec, { clientId, redirectUri, state: nonce }), 302)
  }

  /* ── step 2: callback. Verify state, exchange the code, seal the tokens. ── */
  const jar = await cookies()
  const cookie = jar.get('leads_oauth')?.value ?? ''
  const [cookieProvider, cookieNonce] = cookie.split(':')
  if (cookieProvider !== provider || !cookieNonce || cookieNonce !== state) return fail(403, 'bad_state', 'That sign-in link expired or was tampered with. Start again.')

  const clientId = oauthSpec.provider === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.META_APP_ID
  const clientSecret = oauthSpec.provider === 'google' ? process.env.GOOGLE_CLIENT_SECRET : process.env.META_APP_SECRET
  if (!clientId || !clientSecret) return fail(409, 'needs_credentials', 'Provider credentials are missing.')

  let tokens: OAuthTokenResult
  try {
    tokens = await exchangeOAuthCode({
      provider: oauthSpec.provider,
      tokenUrl: oauthSpec.tokenUrl,
      clientId,
      clientSecret,
      redirectUri,
      code,
    })
  } catch {
    jar.delete('leads_oauth')
    jar.delete('leads_oauth_label')
    return fail(502, 'exchange_failed', 'The provider could not complete the token exchange. Start the connection again.')
  }

  const label = jar.get('leads_oauth_label')?.value ?? spec.name
  const connector = await tx(async (client) => {
    const created = (await client.query(
      `insert into connectors (workspace_id, kind, label, status) values ($1,$2,$3,'active') returning id`,
      [session.workspaceId, provider, label],
    )).rows[0] as { id: string } | undefined
    if (!created) throw new Error('Could not create connector row.')
    // One envelope, AAD bound to this workspace and connector row.
    const blob = seal(JSON.stringify({ access_token: tokens.accessToken, refresh_token: tokens.refreshToken ?? '' }), `${session.workspaceId}|${created.id}`)
    await client.query(
      `insert into oauth_connections (workspace_id, connector_id, provider, scopes, sealed_blob, expires_at)
       values ($1,$2,$3,$4,$5,$6)`,
      [session.workspaceId, created.id, oauthSpec.provider, oauthSpec.scopes.join(' '), blob, tokens.expiresIn ? new Date(Date.now() + tokens.expiresIn * 1000) : null],
    )
    return created
  })

  jar.delete('leads_oauth')
  jar.delete('leads_oauth_label')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'oauth.connected', target: connector.id, ip, detail: { provider } })

  return Response.redirect(`${baseUrl(req)}/app?connected=${provider}`, 302)
}

export const GET = safe(getOAuth)
