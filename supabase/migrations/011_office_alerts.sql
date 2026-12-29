-- ─── Alerts for the office ──────────────────────────────────────────────────
-- CRM users get a push notification and an email when a website order comes
-- in, and again when a lead has gone 24 hours with nothing new on its
-- timeline (app/api/cron/alerts). Leads in Scheduled or later are left alone.

-- A phone or computer that turned on push is now either a contractor's or a
-- CRM user's.
alter table push_subscriptions alter column contractor_id drop not null;
alter table push_subscriptions add column user_id uuid references crm_users (id) on delete cascade;
alter table push_subscriptions add constraint push_subscriptions_owner_check
  check (num_nonnulls(contractor_id, user_id) = 1);
create index push_subscriptions_user_idx on push_subscriptions (user_id);

-- When the office was last told this lead needs attention, so the next
-- reminder waits another 24 hours.
alter table leads add column attention_alerted_at timestamptz;

-- Open leads before Scheduled with nothing on their timeline (and no
-- reminder) for p_hours. Marks them reminded and returns them, so two runs
-- at once can't both send.
create function crm_take_stale_leads(p_hours integer) returns table (lead_id uuid)
language plpgsql as $$
begin
  return query
  with scheduled as (
    select position from pipeline_stages where system_key = 'scheduled'
  ),
  stale as (
    select l.id
    from leads l
    join pipeline_stages s on s.id = l.stage_id
    where l.status = 'open'
      and s.position < coalesce((select position from scheduled), 2147483647)
      and s.system_key is distinct from 'installed'
      and greatest(
            l.created_at,
            l.attention_alerted_at,
            (select max(a.created_at) from activity a where a.lead_id = l.id)
          ) < now() - make_interval(hours => p_hours)
    for update of l skip locked
  )
  update leads set attention_alerted_at = now()
  from stale
  where leads.id = stale.id
  returning leads.id as lead_id;
end $$;

revoke execute on function crm_take_stale_leads(integer) from public, anon, authenticated;
grant execute on function crm_take_stale_leads(integer) to service_role;
