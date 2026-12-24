-- A counter that goes up on every write, so open CRM pages and the
-- contractor app can cheaply ask "did anything change?" and reload only
-- when it did (app/api/changes). A sequence never blocks writers.

create sequence crm_changes;

create function crm_bump_changes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform nextval('crm_changes');
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'crm_users', 'contractors', 'settings', 'pipeline_stages', 'contacts', 'leads', 'payments', 'activity',
    'products', 'customer_products', 'shipments', 'contractor_notes', 'job_photos', 'tasks', 'task_products'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on %I for each statement execute function crm_bump_changes()',
      t || '_changes', t
    );
  end loop;
end $$;

create function crm_change_count() returns bigint
language sql stable security definer set search_path = public as $$
  select last_value from crm_changes
$$;

revoke all on function crm_bump_changes(), crm_change_count() from public, anon, authenticated;
grant execute on function crm_change_count() to service_role;
