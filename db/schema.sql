-- LEads — schema. Multi-tenant by workspace_id on every row, no exceptions.
-- Postgres 14+. Run once, or let the app create it on first request.

-- gen_random_uuid() is built into PostgreSQL 13+, so no extension is required.

create table if not exists workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  slug        text unique not null check (slug ~ '^[a-z0-9-]{3,40}$'),
  plan        text not null default 'trial' check (plan in ('trial','starter','growth','scale')),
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

-- ── credentials entered inside the app, not in Railway variables ─────────
-- workspace_id is null for platform-level keys (the first-owner lock, the UPI id).
create table if not exists app_settings (
  -- a sentinel instead of NULL: the primary key must be plain columns, and a NULL would let the
  -- same key be inserted twice at platform level
  workspace_id  uuid not null default '00000000-0000-0000-0000-000000000000'::uuid
                references workspaces(id) on delete cascade,
  key           text not null,
  -- AES-256-GCM envelope, AAD = workspaceId|key. Never returned by any API.
  sealed_value  text not null,
  hint          text not null default '',
  updated_by    uuid references users(id) on delete set null,
  updated_at    timestamptz not null default now(),
  primary key (workspace_id, key)
);

create table if not exists platform_settings (
  key         text primary key,
  value       text not null,
  updated_at  timestamptz not null default now()
);

-- ── multi-tenant SaaS: verification, plans, payments, bots ───────────────
alter table users add column if not exists email_verified_at timestamptz;
alter table users add column if not exists is_platform_admin boolean not null default false;
alter table workspaces add column if not exists plan text not null default 'trial';
alter table workspaces add column if not exists suspended_at timestamptz;

create table if not exists email_verifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users(id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- A payment is submitted by an owner with the UTR of their UPI transfer, then reviewed by the
-- platform admin. Money never touches this app: the UPI id is yours, the proof is the reference.
create table if not exists payments (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  plan          text not null,
  amount_paise  integer not null,
  utr           text not null,
  note          text not null default '',
  status        text not null default 'submitted',
  submitted_by  uuid references users(id) on delete set null,
  reviewed_by   uuid references users(id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists payments_workspace_idx on payments (workspace_id, created_at desc);
create unique index if not exists payments_utr_idx on payments (lower(utr));

-- The hosted bot: a workspace picks a template, pastes its own Meta credentials, and the
-- provisioner takes over. Status is the only thing the customer needs to watch.
create table if not exists bots (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  channel       text not null,
  template      text not null,
  status        text not null default 'pending',
  provider_ref  text,
  last_error    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (workspace_id, channel)
);

-- a session can be pointed at one of the user's workspaces, so switching does not need a new login
alter table sessions add column if not exists workspace_id uuid references workspaces(id) on delete set null;

-- ── MFA and session control ──────────────────────────────────────────────
alter table users add column if not exists totp_secret text;
alter table users add column if not exists totp_enabled_at timestamptz;

create table if not exists recovery_codes (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references users(id) on delete cascade,
  code_hash text not null,
  used_at   timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists recovery_codes_user_idx on recovery_codes (user_id);

-- ── indexes for 20–30 businesses on one instance ─────────────────────────
-- every list query filters by workspace and orders by recency; without these the inbox degrades
create index if not exists leads_ws_created_idx on leads (workspace_id, created_at desc);
create index if not exists leads_ws_stage_idx on leads (workspace_id, stage);
create index if not exists leads_ws_external_idx on leads (workspace_id, external_id);
create index if not exists connectors_ws_idx on connectors (workspace_id);
create index if not exists connectors_hook_idx on connectors (hook_key);
create index if not exists sessions_token_idx on sessions (token_hash);
create index if not exists sessions_user_idx on sessions (user_id);
create index if not exists memberships_user_idx on memberships (user_id);
create index if not exists audit_ws_created_idx on audit_log (workspace_id, created_at desc);
create index if not exists app_settings_ws_idx on app_settings (workspace_id);

-- ── orchestration: workflows, runs, and the agents they call ──────────────
create table if not exists workflows (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name         text not null,
  -- the graph: { trigger, conditions[], actions[] }. Kept as jsonb so a new action kind does not
  -- need a migration; the runner validates the shape before it executes anything.
  graph        jsonb not null,
  enabled      boolean not null default true,
  created_by   uuid references users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists workflows_ws_idx on workflows (workspace_id, enabled);
create index if not exists workflows_trigger_idx on workflows (workspace_id, (graph->>'trigger')) where enabled;

create table if not exists workflow_runs (
  id            uuid primary key default gen_random_uuid(),
  workflow_id   uuid not null references workflows(id) on delete cascade,
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  lead_id       uuid references leads(id) on delete set null,
  status        text not null default 'running',
  event         jsonb not null default '{}'::jsonb,
  log           jsonb not null default '[]'::jsonb,
  error         text,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz
);
create index if not exists runs_ws_idx on workflow_runs (workspace_id, started_at desc);
create index if not exists runs_workflow_idx on workflow_runs (workflow_id, started_at desc);

-- one row per outbound call, so a calling agent has the same audit trail as everything else
create table if not exists calls (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  lead_id      uuid references leads(id) on delete set null,
  provider     text not null,
  to_number    text not null,
  script       text not null default '',
  status       text not null default 'queued',
  provider_ref text,
  outcome      text,
  duration_s   integer,
  last_error   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists calls_ws_idx on calls (workspace_id, created_at desc);

-- ── in-app notifications: everything the team needs to see, in one place ──
create table if not exists notifications (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  kind         text not null default 'info',
  title        text not null,
  body         text not null default '',
  href         text,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists notifications_ws_idx on notifications (workspace_id, created_at desc);
create index if not exists notifications_unread_idx on notifications (workspace_id) where read_at is null;

-- ── entitlement: nothing expensive runs until a payment is approved ────────
alter table workspaces add column if not exists trial_ends_at timestamptz not null default (now() + interval '14 days');
alter table workspaces add column if not exists paid_until timestamptz;
alter table workspaces add column if not exists approved_at timestamptz;

-- the payment that was approved is the record of why a workspace is active
create index if not exists payments_status_idx on payments (status, created_at desc);


-- ── plan vocabulary migration ────────────────────────────────────────────
-- an earlier version allowed only 'free' and 'team'; lib/plans.ts has four plans. Without this,
-- approving a Starter payment failed with a constraint violation and the customer stayed locked out.
alter table workspaces drop constraint if exists workspaces_plan_check;
update workspaces set plan = 'trial'   where plan = 'free';
update workspaces set plan = 'starter' where plan = 'team';
alter table workspaces alter column plan set default 'trial';
alter table workspaces add constraint workspaces_plan_check check (plan in ('trial','starter','growth','scale'));

-- ── workspace preferences the owner actually controls ─────────────────────
alter table workspaces add column if not exists timezone text not null default 'Asia/Kolkata';
-- which events raise an in-app notification; jsonb so a new switch needs no migration
alter table workspaces add column if not exists prefs jsonb not null default '{"notifyNewLead":true,"notifyStageChange":false,"notifyPayment":true,"maskPhones":true}'::jsonb;


-- Keep every public application table closed to direct Data API roles by default.
-- The LEads server uses a private PostgreSQL connection and enforces workspace ownership
-- in its route handlers; no anon/authenticated policies are intended.
do $$
declare
  item record;
begin
  for item in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', item.tablename);
  end loop;
end $$;
