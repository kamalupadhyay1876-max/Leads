# Connecting a source

## Works immediately, no third-party setup

**Webhook.** Connectors, Create. You get `https://your-app/api/hooks/<key>`.

```
curl -X POST https://your-app/api/hooks/<key> \
  -H 'Content-Type: application/json' \
  -d '{"name":"Ravi Sharma","phone":"+919812345678","email":"ravi@example.com","value":45000,"message":"3BHK kitchen"}'
```

Recognised keys: `name`/`full_name`/`customer_name`, `phone`/`mobile`/`contact`, `email`, `company`, `value`/`budget`/`amount`, `message`/`notes`/`comment`, and `id`/`lead_id`/`external_id` for dedupe. Anything else is stored in `payload` so nothing is lost.

The URL is the credential: 128 bits, rate limited to 60 per minute, revocable from the dashboard.

**CSV.** Inbox, Import. Header row plus data; name, phone, email, company, value, notes and source columns are matched by name in any order.

**Manual.** Inbox, Add a lead.

## Needs your credentials

### Google Sheets
1. Google Cloud Console, new project, enable the Google Sheets API.
2. OAuth consent screen, External, add your users as testers.
3. Credentials, OAuth client, Web application, redirect URI `https://your-app/api/oauth/google_sheets`.
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, restart.
5. Connectors, Google Sheets, Connect.

### Meta lead ads (Facebook and Instagram)
1. developers.facebook.com, new app, type Business.
2. Add Facebook Login and Webhooks; request `leads_retrieval`, `pages_show_list`, `pages_read_engagement` (App Review needed for production).
3. Redirect URI `https://your-app/api/oauth/meta_lead_ads`.
4. Set `META_APP_ID` and `META_APP_SECRET`, restart.
5. Connectors, Meta lead ads, Connect.

Meta then POSTs a `leadgen_id`; fetch it from the Graph API and forward the fields to your webhook intake with `source: "meta_lead_ads"`. Keep the page access token server-side.

### WhatsApp Cloud API
1. Meta app, WhatsApp, Configuration.
2. Callback URL `https://your-app/api/hooks/<your-whatsapp-connector-key>`.
3. Verify token: any string you also set as `WHATSAPP_VERIFY_TOKEN`.
4. Subscribe to `messages`. The GET handshake is already implemented.

Inbound messages are free; replies are charged after the first 1,000 service messages per number per month.

## What the client experiences

For the three zero-setup connectors they never touch an environment variable. For the OAuth ones the dashboard names the exact variable to add, because that credential can only come from the business owner.
