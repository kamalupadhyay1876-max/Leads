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
revoke usage on schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
