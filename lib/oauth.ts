export type OAuthProvider = 'google' | 'meta'

export type OAuthTokenResult = {
  accessToken: string
  refreshToken: string | null
  expiresIn: number | null
}

/**
 * Exchange a single-use OAuth authorization code using each provider's documented transport.
 * Google requires form-urlencoded POST; Meta's Graph OAuth endpoint uses GET query parameters.
 * Never log request URLs, bodies, codes or tokens.
 */
export async function exchangeOAuthCode(input: {
  provider: OAuthProvider
  tokenUrl: string
  clientId: string
  clientSecret: string
  redirectUri: string
  code: string
}): Promise<OAuthTokenResult> {
  const endpoint = new URL(input.tokenUrl)
  let init: RequestInit

  if (input.provider === 'google') {
    const body = new URLSearchParams({
      client_id: input.clientId,
      client_secret: input.clientSecret,
      redirect_uri: input.redirectUri,
      code: input.code,
      grant_type: 'authorization_code',
    })
    init = {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    }
  } else {
    // Meta documents this exchange as GET /oauth/access_token with these query parameters.
    endpoint.searchParams.set('client_id', input.clientId)
    endpoint.searchParams.set('client_secret', input.clientSecret)
    endpoint.searchParams.set('redirect_uri', input.redirectUri)
    endpoint.searchParams.set('code', input.code)
    init = { method: 'GET', headers: { Accept: 'application/json' } }
  }

  const response = await fetch(endpoint, {
    ...init,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new Error('OAuth provider request failed or timed out.')
  })

  if (!response.ok) throw new Error('OAuth provider rejected the authorization code.')
  const raw = await response.text()
  if (Buffer.byteLength(raw, 'utf8') > 16 * 1024) throw new Error('OAuth provider response was too large.')

  let value: unknown
  try { value = JSON.parse(raw) } catch { throw new Error('OAuth provider returned an invalid response.') }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('OAuth provider returned an invalid response.')

  const data = value as Record<string, unknown>
  if (typeof data.access_token !== 'string' || data.access_token.length < 1 || data.access_token.length > 8192) {
    throw new Error('OAuth provider did not return a valid access token.')
  }
  if (data.refresh_token !== undefined && (typeof data.refresh_token !== 'string' || data.refresh_token.length > 8192)) {
    throw new Error('OAuth provider returned an invalid refresh token.')
  }
  const expiresIn = data.expires_in === undefined ? null : Number(data.expires_in)
  if (expiresIn !== null && (!Number.isFinite(expiresIn) || expiresIn <= 0 || expiresIn > 31_536_000)) {
    throw new Error('OAuth provider returned an invalid token expiry.')
  }

  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : null,
    expiresIn,
  }
}
