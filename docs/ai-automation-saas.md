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
6. Preview with test conversations; inspect citations/source snippets for answers derived from the business knowledge base.
7. Activate only when the channel grant, webhook subscription, messaging permissions, business profile, and test checks all pass.

## Runtime architecture

- **Channel adapters:** WhatsApp Cloud API and Instagram Messaging normalize inbound events into a common message envelope. Each event is verified against the correct Meta app secret and mapped to a channel connection by provider account ID.
- **Tenant boundary:** Resolve workspace from a server-side channel connection record, never from a customer-supplied workspace ID. All bot, conversation, message, knowledge, usage, and audit rows carry workspace IDs and enforce workspace-scoped queries.
- **Queue:** Webhook handlers verify, deduplicate, persist, enqueue, and acknowledge quickly. Workers process messages with bounded retries, dead-letter handling, per-workspace concurrency, and provider rate limits. Do not run long AI inference inside webhook requests.
- **Bot engine:** Deterministic business rules and approved template flows run before LLM fallback. The model receives only the selected workspace's published knowledge and policy. It must not invent prices, availability, medical/legal advice, or order status.
- **Human handoff:** Store takeover state per conversation. When staff take over, automated replies pause until the conversation is explicitly returned to the bot.
- **Outbound policy:** Respect the provider's messaging windows, approved templates, opt-out requests, rate limits, and applicable law. Log outbound decisions and provider message IDs.
- **Operations:** Provide per-workspace usage limits, message delivery/error logs, retry controls, audit events, data export/deletion, retention controls, and platform abuse suspension.

## Minimum data model

- `bot_templates`: versioned, reviewed templates with category, supported channels, default flows, safety rules, and required business fields.
- `workspace_bots`: workspace, template/version, business profile, status, model policy, and published configuration.
- `channel_connections`: workspace, channel, provider account identifiers, encrypted access grants, granted scopes, token expiry, webhook state, and revocation timestamps.
- `conversations` and `messages`: workspace + channel connection + external conversation/message IDs, deduplication keys, delivery state, and retention metadata.
- `knowledge_sources`: workspace-owned FAQs, catalog/service data, approved documents, and versioned publication state.
- `bot_jobs`: idempotent queue jobs with attempt count, next retry, lease, and terminal error state.
- `bot_audit_events`: workspace, actor/system, action, and redacted detail.

Secrets must use authenticated encryption with AAD binding workspace + channel connection + provider. Never return ciphertext or full tokens to the browser. Never reuse a global customer access token across workspaces.

## Activation gates

A channel is **Connected** only after official authorization succeeds, the provider account is resolved, required scopes are present, the correct webhook is subscribed and verified, and a provider API health check succeeds. A saved API token alone is not a connected channel.

A bot is **Live** only after both the selected channel's activation checks and a successful test message. The UI must distinguish Not connected, Needs action, Connected, Test failed, Paused, and Live.

## Current implementation status

- PR #12 contains the multi-tenant signup/workspace/team/manual-billing foundation and workspace credential storage.
- The billing page now displays a plan-specific UPI QR/deep link when the platform UPI ID is configured. QuickChart generates the QR image; the encoded content contains only merchant UPI details and the selected amount.
- Payment submissions are serialized per workspace to prevent concurrent duplicate pending requests, and the API validates optional JSON fields before indexing the plan catalogue.
- Sessions now fall back to another active membership if the selected workspace is suspended, so a suspended workspace does not unnecessarily lock a multi-workspace user out.
- WhatsApp/Instagram official onboarding, provider-bound channel grants, webhook event routing, durable message queue, AI reply runtime, full versioned template/flow editor, and human handoff are **not yet implemented**. A starter template picker and draft business/FAQ editor are implemented below. Do not market or expose these as live capabilities until their tests pass.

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

This is deliberately not the live bot runtime. The API rejects attempts to set a bot to `active`. WhatsApp/Instagram authorization, token exchange and refresh, webhook subscriptions/signature verification, durable queues, AI inference, outbound messages, test conversations and human takeover remain unimplemented and must pass the launch tests above before activation.
