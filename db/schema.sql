-- LEads — schema. Multi-tenant by workspace_id on every row, no exceptions.
-- Postgres 14+. Run once, or let the app create it on first request.

create extension if not exists "pgcrypto";

create table if not exists workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  slug        text unique not null check (slug ~ '^[a-z0-9-]{3,40}$'),
  plan        text not null default 'free' check (plan in ('free','team')),
  created_at  timestamptz not null default now()
);

create table if not exists users (
  id             uuid primary key default gen_random_uuid(),
  email          text not null,
  password_hash  text not null,
  name           text not null check (char_length(name) between 1 and 80),
  created_at     timestamptz not null default now(),
  last_login_at  timestamptz,
  disabled_at    timestamptz
);
create unique index if not exists users_email_lower_idx on users (lower(email));

create table if not exists memberships (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id      uuid not null references users(id) on delete cascade,
  role         text not null default 'owner' check (role in ('owner','admin','member')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references users(id) on delete cascade,
  token_hash    text unique not null,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null,
  absolute_expires_at timestamptz not null,
  ip            text,
  user_agent    text
);
create index if not exists sessions_user_idx on sessions (user_id);

create table if not exists connectors (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references workspaces(id) on delete cascade,
  kind           text not null check (kind in ('webhook','csv','manual','google_sheets','meta_lead_ads','whatsapp')),
  label          text not null check (char_length(label) between 1 and 60),
  status         text not null default 'active' check (status in ('active','paused','reauth_required')),
  -- public identifier for inbound webhooks; the secret itself is separate
  hook_key       text unique,
  -- AES-256-GCM envelope, AAD = workspace_id|connector_id. Never returned by the API.
  secret_sealed  text,
  secret_hint    text,
  config         jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  last_event_at  timestamptz,
  revoked_at     timestamptz
);
create index if not exists connectors_ws_idx on connectors (workspace_id, created_at desc);

create table if not exists oauth_connections (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  connector_id  uuid not null references connectors(id) on delete cascade,
  provider      text not null,
  provider_account text,
  scopes        text,
  sealed_blob   text not null,          -- access + refresh in one envelope, never split
  expires_at    timestamptz,
  created_at    timestamptz not null default now(),
  revoked_at    timestamptz
);
create unique index if not exists oauth_connector_idx on oauth_connections (connector_id);

create table if not exists leads (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  connector_id  uuid references connectors(id) on delete set null,
  source        text not null,
  name          text not null check (char_length(name) between 1 and 120),
  phone         text,
  email         text,
  company       text,
  value         integer not null default 0 check (value >= 0),
  stage         text not null default 'new' check (stage in ('new','contacted','qualified','won','lost')),
  notes         text not null default '',
  external_id   text,
  payload       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists leads_ws_created_idx on leads (workspace_id, created_at desc);
create index if not exists leads_ws_stage_idx on leads (workspace_id, stage);
create index if not exists leads_phone_idx on leads (workspace_id, phone);
create unique index if not exists leads_dedupe_idx on leads (workspace_id, external_id) where external_id is not null;

create table if not exists api_keys (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  label         text not null default 'key',
  prefix        text not null,
  key_hash      text unique not null,
  created_by    uuid references users(id) on delete set null,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
create index if not exists api_keys_ws_idx on api_keys (workspace_id);

create table if not exists audit_log (
  id            bigserial primary key,
  workspace_id  uuid references workspaces(id) on delete cascade,
  actor         text not null,
  action        text not null,
  target        text,
  ip            text,
  detail        jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index if not exists audit_ws_idx on audit_log (workspace_id, created_at desc);

-- ── upgrade: ownership, loss reasons, team invites ──────────────────────
alter table leads add column if not exists assigned_to uuid references users(id) on delete set null;
alter table leads add column if not exists lost_reason text not null default '';
alter table leads add column if not exists first_contact_at timestamptz;
create index if not exists leads_assigned_idx on leads (workspace_id, assigned_to);
create index if not exists leads_idle_idx on leads (workspace_id, updated_at);

create table if not exists invites (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  email         text not null,
  role          text not null default 'member' check (role in ('owner','admin','member')),
  token_hash    text unique not null,
  invited_by    uuid references users(id) on delete set null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  accepted_at   timestamptz
);
create unique index if not exists invites_pending_idx on invites (workspace_id, lower(email)) where accepted_at is null;

-- ── password reset: single use, hashed, 30 minutes ──────────────────────
create table if not exists password_resets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  token_hash  text unique not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  ip          text
);
create index if not exists password_resets_user_idx on password_resets (user_id);


-- Supabase Data API hardening: the app uses a trusted server-side Postgres
-- connection, not Supabase Auth. Enable RLS on every public table and define
-- no anon/authenticated policies; API clients cannot bypass the app's own
-- workspace/session authorization. The server's database owner connection
-- retains access for the application.
alter table workspaces enable row level security;
alter table users enable row level security;
alter table memberships enable row level security;
alter table sessions enable row level security;
alter table connectors enable row level security;
alter table oauth_connections enable row level security;
alter table leads enable row level security;
alter table api_keys enable row level security;
alter table audit_log enable row level security;
alter table invites enable row level security;
alter table password_resets enable row level security;

-- Foreign-key indexes for join/delete performance.
create index if not exists api_keys_created_by_idx on api_keys (created_by);
create index if not exists invites_invited_by_idx on invites (invited_by);
create index if not exists leads_assigned_to_fk_idx on leads (assigned_to);
create index if not exists leads_connector_fk_idx on leads (connector_id);
create index if not exists memberships_user_fk_idx on memberships (user_id);
create index if not exists oauth_connections_workspace_fk_idx on oauth_connections (workspace_id);

-- The app uses its own server-side Postgres session model, not Supabase Auth/Data API.
-- Browser API roles must not have direct access to customer or authentication tables.
revoke all privileges on all tables in schema public from anon, authenticated;
revoke all privileges on all sequences in schema public from anon, authenticated;
revoke usage on schema public from public;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;


-- SaaS foundation: additive migration. Existing tables and tenant data remain intact.
alter table workspaces add column if not exists status text not null default 'active';
alter table workspaces add column if not exists suspended_at timestamptz;
alter table workspaces add column if not exists suspended_reason text;
do $$ begin
 if not exists (select 1 from pg_constraint where conname='workspaces_status_check') then
  alter table workspaces add constraint workspaces_status_check check (status in ('active','suspended','closed'));
 end if;
end $$;
create table if not exists platform_admins (user_id uuid primary key references users(id) on delete cascade, role text not null default 'super_admin' check (role in ('super_admin','support')), created_at timestamptz not null default now(), created_by uuid references users(id) on delete set null);
create table if not exists subscriptions (id uuid primary key default gen_random_uuid(), workspace_id uuid not null unique references workspaces(id) on delete cascade, plan_code text not null default 'free' check (plan_code in ('free','starter','growth','business')), status text not null default 'active' check (status in ('trialing','active','past_due','pending','cancelled','suspended')), billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly','yearly')), amount_paise bigint not null default 0 check (amount_paise >= 0), currency char(3) not null default 'INR', current_period_start timestamptz not null default now(), current_period_end timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists payment_requests (id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade, plan_code text not null check (plan_code in ('starter','growth','business')), amount_paise bigint not null check (amount_paise > 0), upi_reference text not null, payer_name text not null, status text not null default 'pending' check (status in ('pending','approved','rejected')), reviewed_by uuid references users(id) on delete set null, reviewed_at timestamptz, review_note text, created_at timestamptz not null default now());
create unique index if not exists payment_requests_reference_unique on payment_requests (lower(upi_reference));
create index if not exists payment_requests_workspace_idx on payment_requests (workspace_id, created_at desc);
create table if not exists platform_billing_settings (id boolean primary key default true check (id), upi_id text, payee_name text, instructions text not null default 'Pay using your UPI app, then submit the UTR/reference. Access is activated only after manual verification.', updated_at timestamptz not null default now());
insert into platform_billing_settings (id) values (true) on conflict (id) do nothing;
create table if not exists platform_audit_log (id bigserial primary key, actor_user_id uuid references users(id) on delete set null, action text not null, target_type text not null, target_id text, detail jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());
create index if not exists platform_audit_created_idx on platform_audit_log (created_at desc);
alter table platform_admins enable row level security;
alter table subscriptions enable row level security;
alter table payment_requests enable row level security;
alter table platform_billing_settings enable row level security;
alter table platform_audit_log enable row level security;
revoke all privileges on platform_admins, subscriptions, payment_requests, platform_billing_settings, platform_audit_log from anon, authenticated;


-- SaaS completion: verified public registration, session workspace selection and
-- tenant-scoped integration credentials. All statements are additive/idempotent.
alter table sessions add column if not exists active_workspace_id uuid references workspaces(id) on delete set null;
create table if not exists pending_business_signups (
 id uuid primary key default gen_random_uuid(),
 email text not null,
 name text not null,
 workspace_name text not null,
 workspace_slug text not null,
 password_hash text not null,
 token_hash text not null unique,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null
);
create unique index if not exists pending_signup_email_idx on pending_business_signups(lower(email));
create index if not exists pending_signup_expiry_idx on pending_business_signups(expires_at);
create table if not exists workspace_integration_secrets (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references workspaces(id) on delete cascade,
 connector_id uuid not null references connectors(id) on delete cascade,
 provider text not null check (provider in ('google','meta','whatsapp','webhook','custom')),
 label text not null,
 secret_sealed text not null,
 secret_hint text not null default '',
 created_by uuid references users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 revoked_at timestamptz
);
create index if not exists workspace_integration_secrets_ws_idx on workspace_integration_secrets(workspace_id,created_at desc);
create table if not exists workspace_settings (
 workspace_id uuid primary key references workspaces(id) on delete cascade,
 timezone text not null default 'Asia/Kolkata',
 currency char(3) not null default 'INR',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table pending_business_signups enable row level security;
alter table workspace_integration_secrets enable row level security;
alter table workspace_settings enable row level security;
revoke all privileges on pending_business_signups,workspace_integration_secrets,workspace_settings from anon,authenticated;

alter table workspace_integration_secrets add column if not exists connector_id uuid references connectors(id) on delete cascade;
create index if not exists workspace_integration_secrets_connector_idx on workspace_integration_secrets(workspace_id,connector_id) where revoked_at is null;


-- Hosted AI automation configuration foundation. Every record is workspace-scoped.
create unique index if not exists payment_requests_one_pending_per_workspace on payment_requests(workspace_id) where status='pending';

create table if not exists automation_bots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  template_code text not null,
  channels text[] not null default array['whatsapp','instagram']::text[],
  business_profile jsonb not null default '{}'::jsonb,
  instructions text not null default '',
  status text not null default 'draft' check (status in ('draft','testing','active','paused')),
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,workspace_id)
);
create index if not exists automation_bots_workspace_idx on automation_bots(workspace_id,created_at desc);

create table if not exists automation_knowledge (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  bot_id uuid not null,
  question text not null check (char_length(question) between 2 and 500),
  answer text not null check (char_length(answer) between 2 and 4000),
  created_at timestamptz not null default now(),
  foreign key(bot_id,workspace_id) references automation_bots(id,workspace_id) on delete cascade
);
create index if not exists automation_knowledge_bot_idx on automation_knowledge(workspace_id,bot_id,created_at desc);

create table if not exists automation_channel_links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  bot_id uuid not null,
  channel text not null check (channel in ('whatsapp','instagram')),
  connector_id uuid references connectors(id) on delete set null,
  status text not null default 'not_connected' check (status in ('not_connected','pending','connected','needs_reauth','disconnected')),
  provider_account_id text,
  display_name text,
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bot_id,channel),
  foreign key(bot_id,workspace_id) references automation_bots(id,workspace_id) on delete cascade
);
create index if not exists automation_channel_links_workspace_idx on automation_channel_links(workspace_id,channel,status);

create table if not exists automation_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  bot_id uuid references automation_bots(id) on delete set null,
  channel text not null check (channel in ('whatsapp','instagram')),
  event_type text not null,
  external_event_id text,
  payload jsonb not null default '{}'::jsonb,
  processing_status text not null default 'received' check (processing_status in ('received','queued','processed','failed','ignored')),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create unique index if not exists automation_events_dedupe_idx on automation_events(workspace_id,channel,external_event_id) where external_event_id is not null;
create index if not exists automation_events_queue_idx on automation_events(processing_status,created_at) where processing_status in ('received','queued');

alter table automation_bots enable row level security;
alter table automation_knowledge enable row level security;
alter table automation_channel_links enable row level security;
alter table automation_events enable row level security;
revoke all privileges on automation_bots,automation_knowledge,automation_channel_links,automation_events from anon,authenticated;


-- Official Meta channel grants, one-time OAuth state, durable conversation history,
-- and retryable webhook event processing. Additive/idempotent only.
alter table automation_channel_links add column if not exists access_token_sealed text;
alter table automation_channel_links add column if not exists token_expires_at timestamptz;
alter table automation_channel_links add column if not exists granted_scopes text[] not null default '{}'::text[];
alter table automation_channel_links add column if not exists provider_business_id text;
alter table automation_channel_links add column if not exists last_error text;
alter table automation_channel_links add column if not exists webhook_verified_at timestamptz;
create unique index if not exists automation_channel_provider_account_idx
  on automation_channel_links(channel,provider_account_id)
  where provider_account_id is not null and status='connected';
create unique index if not exists automation_channel_link_id_workspace_idx
  on automation_channel_links(id,workspace_id);

create table if not exists automation_oauth_states (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  bot_id uuid not null,
  channel_link_id uuid not null,
  channel text not null check (channel in ('whatsapp','instagram')),
  state_hash text not null unique,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  foreign key(bot_id,workspace_id) references automation_bots(id,workspace_id) on delete cascade,
  foreign key(channel_link_id,workspace_id) references automation_channel_links(id,workspace_id) on delete cascade
);
create index if not exists automation_oauth_states_expiry_idx on automation_oauth_states(expires_at) where used_at is null;

create table if not exists automation_conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  bot_id uuid not null,
  channel_link_id uuid not null,
  channel text not null check (channel in ('whatsapp','instagram')),
  external_user_id text not null,
  status text not null default 'open' check (status in ('open','human','opted_out','closed')),
  last_user_message_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,workspace_id),
  unique(workspace_id,channel_link_id,external_user_id),
  foreign key(bot_id,workspace_id) references automation_bots(id,workspace_id) on delete cascade,
  foreign key(channel_link_id,workspace_id) references automation_channel_links(id,workspace_id) on delete cascade
);
create index if not exists automation_conversations_workspace_idx on automation_conversations(workspace_id,updated_at desc);

create table if not exists automation_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  conversation_id uuid not null,
  direction text not null check (direction in ('inbound','outbound')),
  body text not null default '',
  external_message_id text,
  delivery_status text not null default 'received' check (delivery_status in ('received','queued','sent','failed')),
  created_at timestamptz not null default now(),
  foreign key(conversation_id,workspace_id) references automation_conversations(id,workspace_id) on delete cascade
);
create unique index if not exists automation_messages_external_unique
  on automation_messages(workspace_id,external_message_id)
  where external_message_id is not null;
create index if not exists automation_messages_conversation_idx on automation_messages(workspace_id,conversation_id,created_at);

alter table automation_events add column if not exists attempt_count integer not null default 0;
alter table automation_events add column if not exists locked_at timestamptz;
alter table automation_events add column if not exists next_attempt_at timestamptz not null default now();
alter table automation_events add column if not exists last_error text;
create index if not exists automation_events_retry_idx
  on automation_events(next_attempt_at,created_at)
  where processing_status in ('received','queued');

alter table automation_oauth_states enable row level security;
alter table automation_conversations enable row level security;
alter table automation_messages enable row level security;
revoke all privileges on automation_oauth_states,automation_conversations,automation_messages from anon,authenticated;
