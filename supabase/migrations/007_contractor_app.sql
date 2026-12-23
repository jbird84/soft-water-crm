-- Contractor app: install windows, job types, what the contractor did on the
-- job (arrived, photos, notes, ended), push notifications, reschedules.

-- ─── When and what ──────────────────────────────────────────────────────────
-- install_time: when the 4-hour window starts, wall clock in the business
-- time zone (Settings). job_type: what's being done.
alter table leads
  add column install_time time,
  add column job_type     text check (job_type in ('softener', 'ro', 'softener_ro', 'maintenance')),
  -- Filled in by the contractor app
  add column arrived_at   timestamptz,
  add column ended_at     timestamptz,
  add column ended_by     uuid references contractors (id) on delete set null;

create index leads_contractor_idx on leads (contractor_id) where contractor_id is not null;
create index leads_ended_by_idx on leads (ended_by, ended_at) where ended_by is not null;

-- Existing jobs: read the type from the title the website sends
update leads set job_type = case
  when title ilike '%reverse osmosis%' and title ilike '%softener%' then 'softener_ro'
  when title ilike '%reverse osmosis%' then 'ro'
  when title ilike '%softener%' then 'softener'
  when title ilike '%maintenance%' then 'maintenance'
end;

-- ─── Timeline entries can come from a contractor ────────────────────────────
alter table activity add column contractor_id uuid references contractors (id) on delete set null;

alter table activity drop constraint activity_kind_check;
alter table activity add constraint activity_kind_check
  check (kind in ('note', 'created', 'stage', 'follow_up', 'reopened', 'completed', 'payment', 'assigned', 'product',
                  'job', 'rescheduled'));

-- ─── Contractor Notes (on the customer's profile) ───────────────────────────
-- id comes from the app, so a note sent twice (bad signal, retry) is saved once.
create table contractor_notes (
  id             uuid primary key,
  contact_id     uuid not null references contacts (id) on delete cascade,
  lead_id        uuid references leads (id) on delete set null,
  contractor_id  uuid references contractors (id) on delete set null,
  body           text not null check (length(trim(body)) > 0),
  written_at     timestamptz not null,  -- on the phone, maybe before it had signal
  created_at     timestamptz not null default now()
);

create index contractor_notes_contact_idx on contractor_notes (contact_id, written_at desc);

-- ─── Job photos ─────────────────────────────────────────────────────────────
-- Private bucket: customers' homes. The CRM shows them through short-lived
-- signed links. id comes from the app, like notes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-photos', 'job-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create table job_photos (
  id             uuid primary key,
  lead_id        uuid not null references leads (id) on delete cascade,
  contractor_id  uuid references contractors (id) on delete set null,
  kind           text not null check (kind in ('start', 'end')),
  path           text not null,
  taken_at       timestamptz not null,
  created_at     timestamptz not null default now()
);

create index job_photos_lead_idx on job_photos (lead_id, taken_at);

-- ─── Push notifications: one row per phone that turned them on ──────────────
create table push_subscriptions (
  id             uuid primary key default gen_random_uuid(),
  contractor_id  uuid not null references contractors (id) on delete cascade,
  endpoint       text not null unique,
  p256dh         text not null,
  auth           text not null,
  created_at     timestamptz not null default now()
);

create index push_subscriptions_contractor_idx on push_subscriptions (contractor_id);

-- ─── End job: needs a start and an end photo, then moves to Installed ───────
-- p_at is when they tapped it on the phone. Returns false if it was already
-- ended (a retry), raises if it isn't theirs or photos are missing.
create function crm_end_job(p_lead_id uuid, p_contractor_id uuid, p_at timestamptz) returns boolean
language plpgsql as $$
declare
  v_lead leads;
  v_name text;
  v_installed pipeline_stages;
begin
  select * into v_lead from leads where id = p_lead_id for update;
  if v_lead.id is null or v_lead.contractor_id is distinct from p_contractor_id or v_lead.status <> 'open' then
    raise exception 'not_your_job';
  end if;
  if v_lead.ended_at is not null then
    return false;
  end if;
  if not exists (select 1 from job_photos where lead_id = p_lead_id and kind = 'start')
     or not exists (select 1 from job_photos where lead_id = p_lead_id and kind = 'end') then
    raise exception 'photos_missing';
  end if;

  select * into v_installed from pipeline_stages where system_key = 'installed';
  update leads
  set ended_at = p_at,
      ended_by = p_contractor_id,
      arrived_at = coalesce(arrived_at, p_at),
      stage_id = v_installed.id,
      position = case when stage_id = v_installed.id then position else crm_next_position(v_installed.id) end
  where id = p_lead_id;

  select name into v_name from contractors where id = p_contractor_id;
  insert into activity (contact_id, lead_id, contractor_id, kind, body, created_at)
  values (v_lead.contact_id, p_lead_id, p_contractor_id, 'job',
          v_name || ' ended the job. Moved to ' || v_installed.name || '.', p_at);
  return true;
end $$;

-- ─── Lock it down ───────────────────────────────────────────────────────────
alter table contractor_notes   enable row level security;
alter table job_photos         enable row level security;
alter table push_subscriptions enable row level security;
revoke all on contractor_notes, job_photos, push_subscriptions from anon, authenticated;
grant select, insert, update, delete on contractor_notes, job_photos, push_subscriptions to service_role;
revoke execute on function crm_end_job(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function crm_end_job(uuid, uuid, timestamptz) to service_role;
