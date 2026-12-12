import { cookies } from 'next/headers'
import { getAppSecret } from '@/lib/app-secrets'
import { audit } from '@/lib/audit'
import { getSession } from '@/lib/auth'
import { authorizeUrlFor, specFor, type ConnectorKind } from '@/lib/connectors'
import { newToken, seal } from '@/lib/crypto'
import { one } from '@/lib/db'
import { clientIp, fail, json } from '@/lib/http'

export const dynamic = 'force-dynamic'

const baseUrl = (req: Request) => process.env.APP_URL ?? new URL(req.url).origin

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  const spec = specFor(provider as ConnectorKind)
  if (!spec?.oauth) return fail(404, 'unknown_provider', 'That connector has no OAuth flow.')

  const session = await getSession()
  if (!session) return fail(401, 'unauthorised', 'Sign in first.')

  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const redirectUri = `${baseUrl(req)}/api/oauth/${provider}`

  /* ── step 1: start. Mint a state, keep it in an httpOnly cookie, redirect. ── */
  if (!code) {
    const clientId = spec.oauth.provider === 'google' ? (await getAppSecret('GOOGLE_CLIENT_ID') ?? process.env.GOOGLE_CLIENT_ID) : (await getAppSecret('META_APP_ID') ?? process.env.META_APP_ID)
    if (!clientId) return fail(409, 'needs_credentials', `${spec.oauth.env.join(' and ')} are not set on the server.`)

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

  const clientId = spec.oauth.provider === 'google' ? process.env.GOOGLE_CLIENT_ID : process.env.META_APP_ID
  const clientSecret = spec.oauth.provider === 'google' ? (await getAppSecret('GOOGLE_CLIENT_SECRET') ?? process.env.GOOGLE_CLIENT_SECRET) : (await getAppSecret('META_APP_SECRET') ?? process.env.META_APP_SECRET)
  if (!clientId || !clientSecret) return fail(409, 'needs_credentials', 'Provider credentials are missing.')

  const tokenUrl = new URL(spec.oauth.tokenUrl)
  tokenUrl.searchParams.set('client_id', clientId)
  tokenUrl.searchParams.set('client_secret', clientSecret)
  tokenUrl.searchParams.set('redirect_uri', redirectUri)
  tokenUrl.searchParams.set('code', code)
  if (spec.oauth.provider === 'google') tokenUrl.searchParams.set('grant_type', 'authorization_code')

  const response = await fetch(tokenUrl, { method: 'POST', headers: { Accept: 'application/json' } })
  if (!response.ok) return fail(502, 'exchange_failed', 'The provider rejected the code. Try connecting again.')
  const tokens = (await response.json()) as { access_token?: string; refresh_token?: string; expires_in?: number }

  const label = jar.get('leads_oauth_label')?.value ?? spec.name
  const connector = await one<{ id: string }>(
    `insert into connectors (workspace_id, kind, label, status) values ($1,$2,$3,'active') returning id`,
    [session.workspaceId, provider, label],
  )
  if (!connector) return fail(500, 'connector_failed', 'Could not create the connector.')

  // one envelope, AAD bound to this workspace and this connector row
  const blob = seal(JSON.stringify({ access_token: tokens.access_token ?? '', refresh_token: tokens.refresh_token ?? '' }), `${session.workspaceId}|${connector.id}`)
  await one(
    `insert into oauth_connections (workspace_id, connector_id, provider, scopes, sealed_blob, expires_at)
     values ($1,$2,$3,$4,$5,$6)`,
    [session.workspaceId, connector.id, spec.oauth.provider, spec.oauth.scopes.join(' '), blob, tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null],
  )

  jar.delete('leads_oauth')
  jar.delete('leads_oauth_label')
  await audit({ workspaceId: session.workspaceId, actor: session.email, action: 'oauth.connected', target: connector.id, ip: clientIp(req), detail: { provider } })

  return Response.redirect(`${baseUrl(req)}/app?connected=${provider}`, 302)
}
