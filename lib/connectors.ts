/** The connector registry. Each entry says what it needs and what it does. */

export type ConnectorKind = 'webhook' | 'csv' | 'manual' | 'google_sheets' | 'meta_lead_ads' | 'whatsapp'

export type ProviderSpec = {
  kind: ConnectorKind
  name: string
  blurb: string
  /** OAuth providers need the customer's own app credentials; the rest work immediately. */
  oauth?: { provider: 'google' | 'meta'; env: [string, string]; scopes: string[]; authorizeUrl: string; tokenUrl: string }
  needsEnv?: string[]
}

export const CONNECTORS: ProviderSpec[] = [
  {
    kind: 'webhook',
    name: 'Webhook',
    blurb: 'A private URL any form, landing page or Zapier-style tool can POST to. Works the moment you create it.',
  },
  {
    kind: 'csv',
    name: 'CSV import',
    blurb: 'Upload or paste a spreadsheet export. Column names are matched automatically.',
  },
  {
    kind: 'manual',
    name: 'Manual entry',
    blurb: 'Add a lead by hand from the inbox.',
  },
  {
    kind: 'google_sheets',
    name: 'Google Sheets',
    blurb: 'Pull new rows from a sheet every time you sync. Needs your own Google OAuth app.',
    oauth: {
      provider: 'google',
      env: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
      scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly', 'https://www.googleapis.com/auth/userinfo.email'],
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
    },
  },
  {
    kind: 'meta_lead_ads',
    name: 'Meta lead ads',
    blurb: 'Facebook and Instagram lead forms, pulled through the Graph API. Needs your own Meta app.',
    oauth: {
      provider: 'meta',
      env: ['META_APP_ID', 'META_APP_SECRET'],
      scopes: ['leads_retrieval', 'pages_show_list', 'pages_read_engagement'],
      authorizeUrl: 'https://www.facebook.com/v27.0/dialog/oauth',
      tokenUrl: 'https://graph.facebook.com/v27.0/oauth/access_token',
    },
  },
  {
    kind: 'whatsapp',
    name: 'WhatsApp',
    blurb: 'Meta Cloud API webhook. Paste your verify token, then point Meta at the URL we give you.',
    needsEnv: ['WHATSAPP_VERIFY_TOKEN'],
  },
]

export const specFor = (kind: ConnectorKind) => CONNECTORS.find((item) => item.kind === kind)

export function missingEnv(spec: ProviderSpec): string[] {
  const required = [...(spec.oauth?.env ?? []), ...(spec.needsEnv ?? [])]
  return required.filter((key) => !process.env[key])
}

export function authorizeUrlFor(spec: ProviderSpec, params: { clientId: string; redirectUri: string; state: string }) {
  if (!spec.oauth) return ''
  const url = new URL(spec.oauth.authorizeUrl)
  if (spec.oauth.provider === 'google') {
    url.searchParams.set('client_id', params.clientId)
    url.searchParams.set('redirect_uri', params.redirectUri)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('scope', spec.oauth.scopes.join(' '))
    url.searchParams.set('access_type', 'offline')
    url.searchParams.set('prompt', 'consent')
    url.searchParams.set('state', params.state)
  } else {
    url.searchParams.set('client_id', params.clientId)
    url.searchParams.set('redirect_uri', params.redirectUri)
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('scope', spec.oauth.scopes.join(','))
    url.searchParams.set('state', params.state)
  }
  return url.toString()
}
