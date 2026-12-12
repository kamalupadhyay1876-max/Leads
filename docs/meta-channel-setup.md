# Meta channel onboarding and hosted automation

This integration uses only official Meta authorization, webhooks and messaging APIs. It does not ask customers for Meta passwords, OTPs, cookies or browser sessions.

## Server environment

Configure these variables in Railway (or the production server's secret manager). Never put app secrets or worker tokens in browser-visible variables such as `NEXT_PUBLIC_*`.

| Variable | Purpose |
|---|---|
| `META_APP_ID` | Meta app ID used by WhatsApp Embedded Signup |
| `META_APP_SECRET` | Meta app secret; signs webhook payloads and validates tokens |
| `META_WHATSAPP_CONFIG_ID` | Facebook Login for Business WhatsApp Embedded Signup configuration ID (v4-compatible) |
| `META_WHATSAPP_SOLUTION_ID` | Optional Meta partner solution ID, if Meta issued one for the Tech Provider flow |
| `META_WHATSAPP_REDIRECT_URI` | Exact redirect URI configured in Meta for the WhatsApp code exchange; if Meta's current SDK flow does not use a redirect URI, set the value agreed for that app configuration |
| `META_IG_APP_ID` | Instagram Login app ID (may equal META_APP_ID only if Meta shows the same ID) |
| `META_IG_APP_SECRET` | Instagram Login app secret |
| `META_IG_REDIRECT_URI` | Exact URI: `https://YOUR-LEADS-DOMAIN/api/automations/connect/callback` |
| `META_WEBHOOK_VERIFY_TOKEN` | Random private string entered identically in Meta's webhook setup |
| `META_GRAPH_VERSION` | Graph API version approved for the Meta app; current code default is `v27.0` |
| `AI_API_BASE_URL` | Optional OpenAI-compatible API base URL; omit for OpenAI-compatible default |
| `AI_API_KEY` | Optional AI provider key |
| `AI_MODEL` | Optional model name required with AI_API_KEY |
| `GROQ_API_KEY` | Optional alternative OpenAI-compatible provider key |
| `AUTOMATION_WORKER_TOKEN` | Long random bearer secret for the retry worker |

If no AI provider is configured, the runtime can answer a sufficiently close FAQ match and otherwise sends a conservative handoff message. It must not invent a business answer.

## Meta app setup

1. Create/own a Meta developer app and complete the required business verification and provider onboarding for your business model.
2. Add WhatsApp Business Platform and configure Facebook Login for Business with the WhatsApp Embedded Signup flow. Use a current v4-compatible configuration and copy its Configuration ID into `META_WHATSAPP_CONFIG_ID`.
3. Add the Instagram product using Instagram Login. Request `instagram_business_basic` and `instagram_business_manage_messages`; complete App Review before connecting accounts outside app roles/testers.
4. Add the HTTPS webhook callback URL `https://YOUR-LEADS-DOMAIN/api/webhooks/meta` and the exact `META_WEBHOOK_VERIFY_TOKEN`.
5. Subscribe the app to the WhatsApp `messages` webhook field and the Instagram `messages` webhook field. Ensure the app is in the correct mode and has the approved permissions.
6. Add the exact Instagram OAuth redirect URI from `META_IG_REDIRECT_URI` to the Instagram Login settings.
7. Complete Meta's app review, business verification, Tech Provider / solution provider requirements, and any applicable customer/business verification before public customer onboarding.

Meta may change Embedded Signup versions, permissions, and review requirements. Confirm the configuration in the live Meta App Dashboard before launch.

## Customer connection

- Workspace owner/admin creates an assistant and selects WhatsApp and Instagram.
- Instagram uses the official Instagram Login redirect and stores a long-lived token encrypted with workspace + bot + channel AAD.
- WhatsApp uses Facebook Login for Business Embedded Signup. The server exchanges the returned authorization code, validates token/app/scopes, verifies the selected phone number belongs to the shared WABA, and subscribes the WABA to the app.
- Each channel has an independent status. Reconnection is required after revocation or expiry.
- The first signed inbound message marks that channel's webhook as verified. The assistant cannot be activated until every selected channel has a valid connection and a verified inbound webhook.

## Runtime and worker

Meta POST webhooks are checked using `X-Hub-Signature-256` and `META_APP_SECRET`. The handler maps the provider account ID to one server-side channel connection, deduplicates provider message IDs, stores only a normalized message envelope, and schedules processing after the response.

A durable retry queue is backed by `automation_events`. A trusted scheduler should POST to:

`https://YOUR-LEADS-DOMAIN/api/internal/automation-worker`

with header `Authorization: Bearer YOUR_AUTOMATION_WORKER_TOKEN`, ideally every minute. Keep the worker token private. The endpoint processes a bounded batch and applies retry/backoff. The webhook's immediate after-response processing is best-effort; the scheduled worker recovers jobs after process restarts.

## Safety and limits

- Automatic replies are disabled unless the assistant status is `active`. Draft/testing assistants never send customer replies.
- Replies are conservatively limited to the 24-hour customer-service window for both channels. Approved template messaging outside the window is not implemented.
- Exact approved FAQ matches are answered deterministically. If an AI provider is configured, it receives only the current workspace's business profile, instructions and FAQs.
- STOP / UNSUBSCRIBE / CANCEL / REMOVE ME / OPT OUT suppresses automation for that conversation.
- Unknown questions trigger a conservative handoff response and set the conversation to human takeover.
- Staff can take over, send a manual reply inside the 24-hour window, and return the conversation to the bot.
- Instagram long-lived tokens can be refreshed manually from the channel controls. WhatsApp token renewal is not automated; expired/revoked WhatsApp grants require official Embedded Signup again.
- Media, audio, image understanding, product catalog sync, order/booking integrations, bulk campaigns, template-message management, delivery receipts, and a full SLA/monitoring layer are not included in this phase.
- Store and process customer message data only under a published privacy/retention policy. Add data export/deletion, retention jobs, incident response, and backup/restore before public launch.

## Activation checklist

1. Both selected channels show Connected.
2. Send a real test message to each connected account; the webhook must be accepted and the channel's webhook verification timestamp must be recorded.
3. Add a verified business name and at least one approved non-placeholder FAQ answer.
4. Configure an AI provider if natural-language answers beyond direct FAQ matching are required.
5. Activate only after the API confirms every selected channel has a non-expired encrypted grant and a verified inbound webhook.
6. Confirm the assistant is not sending outside the 24-hour window and test STOP, handoff, manual reply, and return-to-bot behavior.
