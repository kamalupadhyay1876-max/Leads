/**
 * Wiring the webhook, so entering credentials is the last step rather than the second-to-last.
 *
 * Meta does not guess where to send messages: the app has to be told, once, with a callback URL and
 * the verify token it will echo back. Doing that by hand in Meta's console is the step everyone
 * forgets, and the bot then looks broken while everything is actually configured.
 *
 * This needs an app access token, which is `{app-id}|{app-secret}` — the same pair the workspace
 * already pasted in. No extra credential.
 */
const GRAPH = 'https://graph.facebook.com/v27.0'

export type SubscribeResult = { ok: boolean; error?: string; object?: string }

const objectFor = (channel: string) => (channel === 'instagram' ? 'instagram' : 'whatsapp_business_account')

export async function subscribeWebhook(input: {
  appId: string
  appSecret: string
  channel: string
  callbackUrl: string
  verifyToken: string
}): Promise<SubscribeResult> {
  if (!/^\\d{5,30}$/.test(input.appId) || !input.appSecret || input.appSecret.length > 512) {
    return { ok: false, error: 'Meta app credentials are invalid.' }
  }
  if (input.channel !== 'instagram' && input.channel !== 'whatsapp') {
    return { ok: false, error: 'Unsupported Meta webhook channel.' }
  }
  try {
    const callback = new URL(input.callbackUrl)
    if (callback.protocol !== 'https:' || callback.username || callback.password) {
      return { ok: false, error: 'Webhook callback must be a public HTTPS URL.' }
    }
  } catch {
    return { ok: false, error: 'Webhook callback URL is invalid.' }
  }
  if (input.verifyToken.length < 1 || input.verifyToken.length > 512) {
    return { ok: false, error: 'Webhook verify token is invalid.' }
  }

  const object = objectFor(input.channel)
  const body = new URLSearchParams({
    object,
    callback_url: input.callbackUrl,
    verify_token: input.verifyToken,
    // only the message field: subscribing to everything means receiving everything, including noise
    fields: 'messages',
    access_token: `${input.appId}|${input.appSecret}`,
  })

  try {
    const response = await fetch(`${GRAPH}/${input.appId}/subscriptions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    })
    const raw = await response.text()
    if (Buffer.byteLength(raw, 'utf8') > 16 * 1024) return { ok: false, error: 'Meta returned an oversized response.', object }
    const payload = (JSON.parse(raw) as { success?: boolean; error?: { message?: string } })
    if (!response.ok || payload.success === false) {
      return { ok: false, error: payload.error?.message?.slice(0, 180) ?? `Meta answered ${response.status}`, object }
    }
    return { ok: true, object }
  } catch {
    return { ok: false, error: 'Meta webhook subscription request failed or timed out.', object }
  }
}

/** What to check when a subscription fails — the same four causes every time. */
export const subscribeHelp =
  'Meta refused the subscription. The usual causes: the callback URL must be public HTTPS, the app must have WhatsApp (or Instagram) added as a product, and the verify token must match. The URL to use is shown above.'
