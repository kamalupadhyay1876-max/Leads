-- Add indexes for the remaining unindexed foreign keys reported by Supabase's database linter.
-- These are additive, safe to re-run, and do not change application data or row visibility.

create index if not exists api_keys_created_by_idx on public.api_keys (created_by);
create index if not exists app_settings_updated_by_idx on public.app_settings (updated_by);
create index if not exists calls_lead_id_idx on public.calls (lead_id);
create index if not exists email_verifications_user_id_idx on public.email_verifications (user_id);
create index if not exists invites_invited_by_idx on public.invites (invited_by);
create index if not exists leads_assigned_to_fk_idx on public.leads (assigned_to);
create index if not exists leads_connector_id_fk_idx on public.leads (connector_id);
create index if not exists oauth_connections_workspace_id_fk_idx on public.oauth_connections (workspace_id);
create index if not exists payments_reviewed_by_idx on public.payments (reviewed_by);
create index if not exists payments_submitted_by_idx on public.payments (submitted_by);
create index if not exists sessions_workspace_id_idx on public.sessions (workspace_id);
create index if not exists workflow_runs_lead_id_idx on public.workflow_runs (lead_id);
create index if not exists workflows_created_by_idx on public.workflows (created_by);
