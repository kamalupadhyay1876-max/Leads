# LEads AI Automation SaaS — implementation contract

This document records the approved product decisions and the engineering boundary for the next implementation phase. It is not a claim that the bots are already live.

## Locked product decisions

- Billing uses a merchant-owned UPI ID and a displayed QR/deep link. The customer pays in their UPI app and submits the UTR. A Super Admin independently verifies the bank credit before activation.
- Both WhatsApp Business Platform and Instagram Messaging are first-class onboarding targets.
- Customer account passwords, OTPs, session cookies, browser exports, or personal login credentials must never be collected.
- Customer channels must be connected through Meta's official authorization / Embedded Signup flows and workspace-bound provider grants.

## Customer journey

1. Create a business workspace and verify its email.
2. Choose a business template (restaurant, salon, real estate, coaching, jewellery, e-commerce, clinic, hotel, auto, agency, or custom).
3. Select a plan and pay using the platform's merchant UPI QR.
4. Connect WhatsApp and Instagram using official Meta onboarding. Show each channel's eligibility, permissions, and connection state separately.
5. Complete business profile, operating hours, services/products, prices, FAQs, tone, supported languages, and escalation contacts.
6. Use the non-sending reply preview against the saved business profile and approved FAQs; then send a real test inbound message to verify each provider webhook.
7. Activate only when the channel grant, webhook subscription, messaging permissions, business profile, and test checks all pass.

## Runtime architecture

- **Channel adapters:** WhatsApp Cloud API and Instagram Messaging normalize inbound events into a common message envelope. Each event is verified against the correct Meta app secret and mapped to a channel connection by provider account ID.
- **Tenant boundary:** Resolve workspace from a server-side channel connection record, never from a customer-supplied workspace ID. All bot, conversation, message, knowledge, usage, and audit rows carry workspace IDs and enforce workspace-scoped queries.
- **Queue:** Webhook handlers verify, deduplicate, persist, enqueue, and acknowledge quickly. A best-effort after-response processor handles new events; a private scheduled worker retries durable PostgreSQL events with bounded attempts/backoff. Per-workspace concurrency controls, plan quotas, and provider rate-limit enforcement remain launch work.
- **Bot engine:** Deterministic FAQ matching runs before optional OpenAI-compatible/Groq inference. The model receives only the selected workspace's business profile, instructions, and FAQ rows. It must not invent prices, availability, medical/legal advice, or order status.
- **Human handoff:** Store takeover state per conversation. When staff take over, automated replies pause until the conversation is explicitly returned to the bot.
- **Outbound policy:** Respect the provider's messaging windows, approved templates, opt-out requests, rate limits, and applicable law. Log outbound decisions and provider message IDs.
- **Operations:** Retry controls and workspace audit foundations exist. Per-workspace usage limits, delivery receipts, export/deletion workflows, retention jobs, abuse automation, alerting, and incident response still need implementation.

## Minimum data model

- `lib/automation-templates.ts`: ten starter templates stored in source code; a database-backed template version/flow editor remains future work.
- `automation_bots`, `automation_channel_links`, and `automation_knowledge`: workspace-bound assistant, channel and FAQ configuration.
- `automation_oauth_states`: one-time, hashed, short-lived OAuth state bound to the user, workspace, bot and channel.
- `automation_conversations` and `automation_messages`: tenant-bound inbox and message history.
- `automation_events`: deduplicated inbound event queue with attempts, lock timestamps, retry schedule, and terminal error state.

Secrets must use authenticated encryption with AAD binding workspace + channel connection + provider. Never return ciphertext or full tokens to the browser. Never reuse a global customer access token across workspaces.

## Activation gates

A channel is **Connected** only after official authorization succeeds, the provider account is resolved, required scopes are present, the correct webhook is subscribed and verified, and a provider API health check succeeds. A saved API token alone is not a connected channel.

A bot is **Live** only after both the selected channel's activation checks and a successful test message. The UI must distinguish Not connected, Needs action, Connected, Test failed, Paused, and Live.

## Current implementation status

- PR #12 contains the multi-tenant signup/workspace/team/manual-billing foundation and workspace credential storage.
- The billing page now displays a plan-specific UPI QR/deep link when the platform UPI ID is configured. QuickChart generates the QR image; the encoded content contains only merchant UPI details and the selected amount.
- Payment submissions are serialized per workspace to prevent concurrent duplicate pending requests, and the API validates optional JSON fields before indexing the plan catalogue.
- Sessions now fall back to another active membership if the selected workspace is suspended, so a suspended workspace does not unnecessarily lock a multi-workspace user out.
- Official Instagram Business Login and WhatsApp Embedded Signup connection flows are implemented, including one-time workspace-bound OAuth state, token/app/account validation, encrypted per-workspace/per-bot/per-channel token storage, WABA/Instagram webhook subscription calls, Instagram long-lived token refresh, and local disconnect/revocation.
- Meta webhook GET verification and POST HMAC-SHA256 signature checks are implemented. Inbound WhatsApp/Instagram messages are normalized, mapped from provider account ID to a server-side tenant connection, deduplicated, and stored in a durable PostgreSQL event queue.
- A best-effort after-response processor plus an authenticated retry worker endpoint are implemented. Configure a trusted scheduler to call `/api/internal/automation-worker` with `AUTOMATION_WORKER_TOKEN`.
- The runtime supports deterministic FAQ matching, optional OpenAI-compatible / Groq chat completions, conservative no-answer fallback, 24-hour reply-window enforcement, opt-out suppression, and WhatsApp/Instagram text replies.
- A workspace inbox supports conversation history, human takeover, manual replies, and returning conversations to the bot.
- A non-sending preview endpoint and UI let staff test a draft against its current business profile/FAQs. Explicit Activate/Pause controls call server-side readiness checks.
- Activation is blocked until every selected channel has a valid encrypted grant and a first signed inbound webhook, the business name is present, and at least one non-placeholder approved FAQ exists. Draft/testing assistants do not send customer replies.
- This remains an integration-ready implementation, not a verified production bot service: actual Meta credentials, app mode/review, app-level webhook configuration, provider account eligibility, AI provider credentials, scheduled worker, cross-tenant adversarial tests, and real WhatsApp/Instagram end-to-end tests are still required.

## Required launch tests

1. Cross-tenant read/write attempts for every bot, channel, conversation, message, knowledge, job, and usage endpoint.
2. Forged webhook signature, replayed event, duplicate provider message ID, wrong-account mapping, and webhook retry tests.
3. OAuth state/PKCE, callback replay, scope downgrade, token expiry/refresh, revocation, and workspace-AAD swap tests.
4. Prompt injection through inbound messages and uploaded business documents; ensure tenant data cannot leak and unsupported facts trigger a safe fallback.
5. Human takeover race, queue retry/dead-letter, provider throttling, opt-out, messaging-window, and idempotent outbound tests.
6. Backup/restore, retention/deletion, audit redaction, abuse suspension, and incident-response drills.

No launch claim should rely on Terms and Privacy Policy alone. Security depends on isolation, authorization, encryption, operational controls, provider compliance, and tested recovery.


## Draft automation studio now implemented

The current upgrade adds an initial, workspace-scoped setup layer:
- Ten reviewed starter templates for common business categories.
- Draft assistant creation with WhatsApp and Instagram channel targets; both are selected by default.
- Business profile and assistant instruction editing.
- Workspace-bound FAQ/knowledge entries, capped at 100 per bot.
- Separate channel-link state records for each selected bot channel.
- Composite foreign keys bind knowledge and channel-link rows to the same workspace as their bot.
- Security smoke audit now checks that anonymous requests cannot read automation configuration.

The live messaging path is implemented behind explicit activation gates. It is not enabled for any existing bot automatically. Actual customer activation remains blocked until the platform owner configures the Meta app/webhook and the workspace connects both selected channels and sends a signed test message. WhatsApp token refresh is not automated; expired WhatsApp grants require a new Embedded Signup. Instagram long-lived tokens can be refreshed manually from the channel controls.
