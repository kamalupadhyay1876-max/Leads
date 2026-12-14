-- Recreate the LEads application runtime role pair after a database restore.
-- Run as the Supabase postgres/admin role. Set a unique password for
-- leads_runtime_login separately in the Supabase SQL Editor; never commit it here.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'leads_runtime') THEN
    CREATE ROLE leads_runtime NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'leads_runtime_login') THEN
    CREATE ROLE leads_runtime_login LOGIN NOINHERIT;
  END IF;
END $$;

GRANT leads_runtime TO leads_runtime_login;
ALTER ROLE leads_runtime_login SET role = 'leads_runtime';
GRANT CONNECT ON DATABASE postgres TO leads_runtime_login;
GRANT USAGE ON SCHEMA public TO leads_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO leads_runtime;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO leads_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO leads_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO leads_runtime;
REVOKE CREATE ON SCHEMA public FROM leads_runtime;
