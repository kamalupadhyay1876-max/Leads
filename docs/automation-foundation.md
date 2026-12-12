# LEads automation foundation

This upgrade adds a workspace-scoped draft studio for business-specific assistants.

## Included
- Ten built-in business templates: restaurant, salon, real estate, coaching, jewellery, e-commerce, clinic reception, hotel, automobile service and agency.
- Draft assistant creation with WhatsApp and/or Instagram channel targets (both selected by default).
- Workspace-scoped business profile, assistant instructions and up to 100 FAQ/knowledge entries per bot.
- Per-bot channel link records so provider onboarding state can be tracked without mixing businesses.
- Super Admin upload of a merchant UPI QR image (PNG/JPEG/WebP, 1.5 MB maximum). The customer billing page displays that QR and offers a UPI intent link with the selected plan amount.

## Important runtime boundary
This is a configuration and knowledge foundation, not a live chatbot release. The API intentionally refuses to mark a bot active. Live activation still requires:
- Meta Business / WhatsApp Cloud API onboarding and Instagram professional-account authorization with approved scopes.
- Workspace-bound token exchange, encrypted token storage, token refresh/revocation and webhook verification.
- A durable queue, idempotent inbound event processing, retry/dead-letter handling and rate limits.
- An AI provider/model configuration, prompt-injection controls, tenant-isolated retrieval, safe fallback and human handoff.
- Outbound messaging policy enforcement, consent/unsubscribe handling, approved templates where required, and delivery receipts.
- Provider app review, production secrets, backup/restore and adversarial tenant-isolation tests.

Do not collect customer Meta passwords, OTPs, session cookies or personal account credentials. Use official Meta authorization and only request the minimum required permissions.

## UPI QR
The QR is uploaded by a Super Admin from the bank/UPI app's merchant QR. LEads stores it in the platform billing settings and serves it to signed-in billing customers. UTR submission is not payment proof; a human must independently verify the credit before approving a subscription. The UPI intent link is convenience only and does not confirm payment.
