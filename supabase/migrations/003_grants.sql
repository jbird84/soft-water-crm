-- Newer Supabase projects don't give the server key access to new tables
-- automatically. The CRM's server (service_role) needs full access; the
-- browser roles (anon, authenticated) get none, same as the RLS setup.

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Tables and functions added by later migrations get the same.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

revoke all on all tables in schema public from anon, authenticated;
