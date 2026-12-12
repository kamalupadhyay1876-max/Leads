-- Additive SaaS foundation. Existing workspace data is preserved.
alter table workspaces add column if not exists status text not null default 'active';
alter table workspaces add column if not exists suspended_at timestamptz;
alter table workspaces add column if not exists suspended_reason text;
do $$ begin
 if not exists (select 1 from pg_constraint where conname='workspaces_status_check') then
  alter table workspaces add constraint workspaces_status_check check (status in ('active','suspended','closed'));
 end if;
end $$;
create table if not exists platform_admins (
 user_id uuid primary key references users(id) on delete cascade,
 role text not null default 'super_admin' check (role in ('super_admin','support')),
 created_at timestamptz not null default now(),
 created_by uuid references users(id) on delete set null
);
create table if not exists subscriptions (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null unique references workspaces(id) on delete cascade,
 plan_code text not null default 'free' check (plan_code in ('free','starter','growth','business')),
 status text not null default 'active' check (status in ('trialing','active','past_due','pending','cancelled','suspended')),
 billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly','yearly')),
 amount_paise bigint not null default 0 check (amount_paise >= 0),
 currency char(3) not null default 'INR',
 current_period_start timestamptz not null default now(),
 current_period_end timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists payment_requests (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references workspaces(id) on delete cascade,
 plan_code text not null check (plan_code in ('starter','growth','business')),
 amount_paise bigint not null check (amount_paise > 0),
 upi_reference text not null,
 payer_name text not null,
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 reviewed_by uuid references users(id) on delete set null,
 reviewed_at timestamptz,
 review_note text,
 created_at timestamptz not null default now()
);
create unique index if not exists payment_requests_reference_unique on payment_requests (lower(upi_reference));
create index if not exists payment_requests_workspace_idx on payment_requests (workspace_id, created_at desc);
create table if not exists platform_billing_settings (
 id boolean primary key default true check (id),
 upi_id text,
 payee_name text,
 instructions text not null default 'Pay using your UPI app, then submit the UTR/reference. Access is activated only after manual verification.',
 updated_at timestamptz not null default now()
);
insert into platform_billing_settings (id) values (true) on conflict (id) do nothing;
create table if not exists platform_audit_log (
 id bigserial primary key,
 actor_user_id uuid references users(id) on delete set null,
 action text not null,
 target_type text not null,
 target_id text,
 detail jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists platform_audit_created_idx on platform_audit_log (created_at desc);
alter table platform_admins enable row level security;
alter table subscriptions enable row level security;
alter table payment_requests enable row level security;
alter table platform_billing_settings enable row level security;
alter table platform_audit_log enable row level security;
revoke all privileges on platform_admins, subscriptions, payment_requests, platform_billing_settings, platform_audit_log from anon, authenticated;
