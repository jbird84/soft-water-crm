-- Soft Water Pros CRM: foundation
-- Users, contractors, settings, pipeline stages, contacts, leads, payments and
-- the activity timeline.
--
-- Every table has row level security ON with no policies: the browser never
-- reads the database directly. All reads and writes go through the CRM's
-- server code (service role), which checks the signed-in user's role first.

-- ─── People who can sign in to the CRM ──────────────────────────────────────
create table crm_users (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null,
  email       text not null unique,
  role        text not null check (role in ('admin', 'limited')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ─── Contractors: assigned to jobs, can't sign in to the CRM ────────────────
create table contractors (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  phone         text,
  email         text,
  active        boolean not null default true,
  -- Set when they're given access to the contractor app (built later)
  auth_user_id  uuid unique references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- ─── Settings: one row per key ──────────────────────────────────────────────
create table settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

insert into settings (key, value) values
  ('business_name', '"Soft Water Pros"'),
  ('time_zone', '"America/Chicago"');

-- ─── Lead board columns ─────────────────────────────────────────────────────
-- system_key marks the stages the CRM moves leads into on its own (a payment
-- lands in Partially Paid or Paid; Complete Job lives on Installed). Those can
-- be renamed and recolored but not deleted. Any other stage can be added or
-- removed freely.
create table pipeline_stages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  color       text not null default '#74b3a0',
  position    integer not null,
  system_key  text unique check (system_key in ('unpaid', 'partial', 'paid', 'scheduled', 'installed')),
  created_at  timestamptz not null default now()
);

insert into pipeline_stages (name, color, position, system_key) values
  ('Unpaid',         '#94a3b8', 1, 'unpaid'),
  ('Partially Paid', '#d9a441', 2, 'partial'),
  ('Paid',           '#74b3a0', 3, 'paid'),
  ('Scheduled',      '#5b8def', 4, 'scheduled'),
  ('Installed',      '#3f7f6c', 5, 'installed');

-- ─── Contacts: one per phone number ─────────────────────────────────────────
-- Created with the first lead. customer_since is set when their first job is
-- completed, which is what puts them on the Customers tab. A repeat buyer uses
-- the same phone, so every lead they ever make hangs off this one row.
create table contacts (
  id                  uuid primary key default gen_random_uuid(),
  phone               text not null unique,  -- E.164, e.g. +13145551234
  first_name          text not null default '',
  last_name           text not null default '',
  email               text,
  address             text,
  city                text,
  state               text,
  zip                 text,
  birth_date          date,
  stripe_customer_id  text unique,
  -- Card saved at checkout, for balances and recurring products
  stripe_payment_method_id  text,
  customer_since      timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index contacts_customer_since_idx on contacts (customer_since) where customer_since is not null;

-- ─── Leads (jobs) ───────────────────────────────────────────────────────────
-- status: open = on the Leads board, follow_up = customer backed out (Follow-ups
-- tab), completed = job done (lives on the customer's profile).
create table leads (
  id                          uuid primary key default gen_random_uuid(),
  contact_id                  uuid not null references contacts (id) on delete restrict,
  status                      text not null default 'open' check (status in ('open', 'follow_up', 'completed')),
  stage_id                    uuid not null references pipeline_stages (id) on delete restrict,
  position                    double precision not null default 0,  -- order inside its column
  title                       text not null,                       -- e.g. "Water Softener + Reverse Osmosis"
  total_cents                 integer not null default 0 check (total_cents >= 0),
  paid_cents                  integer not null default 0 check (paid_cents >= 0),
  discount_cents              integer not null default 0 check (discount_cents >= 0),
  pay_mode                    text check (pay_mode in ('deposit', 'full')),
  promo_code                  text,
  install_date                date,
  contractor_id               uuid references contractors (id) on delete set null,
  source                      text not null default 'website' check (source in ('website', 'manual')),
  stripe_checkout_session_id  text unique,
  closed_at                   timestamptz,  -- when it moved to follow_up or completed
  close_note                  text,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

create index leads_board_idx on leads (status, stage_id, position);
create index leads_contact_idx on leads (contact_id);
create index leads_closed_idx on leads (status, closed_at);

-- ─── Money in ───────────────────────────────────────────────────────────────
create table payments (
  id                        uuid primary key default gen_random_uuid(),
  contact_id                uuid not null references contacts (id) on delete restrict,
  lead_id                   uuid references leads (id) on delete set null,
  amount_cents              integer not null check (amount_cents > 0),
  kind                      text not null check (kind in ('deposit', 'full', 'balance', 'product', 'other')),
  method                    text not null default 'stripe' check (method in ('stripe', 'cash', 'check', 'other')),
  stripe_payment_intent_id  text unique,  -- makes Stripe webhook retries harmless
  note                      text,
  recorded_by               uuid references crm_users (id) on delete set null,
  created_at                timestamptz not null default now()
);

create index payments_created_idx on payments (created_at);
create index payments_lead_idx on payments (lead_id);

-- ─── Timeline: notes and everything that happened ───────────────────────────
create table activity (
  id          uuid primary key default gen_random_uuid(),
  contact_id  uuid not null references contacts (id) on delete cascade,
  lead_id     uuid references leads (id) on delete cascade,
  author_id   uuid references crm_users (id) on delete set null,
  kind        text not null check (kind in ('note', 'created', 'stage', 'follow_up', 'reopened', 'completed', 'payment', 'assigned')),
  body        text not null,
  created_at  timestamptz not null default now()
);

create index activity_contact_idx on activity (contact_id, created_at desc);
create index activity_lead_idx on activity (lead_id, created_at desc);

-- ─── updated_at ─────────────────────────────────────────────────────────────
create function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger contacts_touch before update on contacts
  for each row execute function touch_updated_at();
create trigger leads_touch before update on leads
  for each row execute function touch_updated_at();

-- ─── Multi-row changes, each in one transaction ─────────────────────────────

-- Position that puts a lead at the bottom of a board column.
create function crm_next_position(p_stage_id uuid) returns double precision
language sql stable as $$
  select coalesce(max(position), 0) + 1 from leads where stage_id = p_stage_id and status = 'open';
$$;

-- Records a payment once (Stripe retries are ignored by payment intent id),
-- adds it to the lead's paid total, and moves the lead from Unpaid/Partially
-- Paid to Partially Paid or Paid. A lead already past Paid stays where it is.
-- Returns false when this payment was already recorded.
create function crm_record_payment(
  p_contact_id uuid,
  p_lead_id uuid,
  p_amount_cents integer,
  p_kind text,
  p_method text,
  p_stripe_payment_intent_id text,
  p_note text,
  p_recorded_by uuid
) returns boolean
language plpgsql as $$
declare
  v_payment_id uuid;
  v_lead leads;
  v_stage pipeline_stages;
  v_target text;
begin
  insert into payments (contact_id, lead_id, amount_cents, kind, method, stripe_payment_intent_id, note, recorded_by)
  values (p_contact_id, p_lead_id, p_amount_cents, p_kind, p_method, p_stripe_payment_intent_id, p_note, p_recorded_by)
  on conflict (stripe_payment_intent_id) do nothing
  returning id into v_payment_id;

  if v_payment_id is null then
    return false;
  end if;

  if p_lead_id is not null then
    update leads set paid_cents = paid_cents + p_amount_cents
    where id = p_lead_id
    returning * into v_lead;

    select * into v_stage from pipeline_stages where id = v_lead.stage_id;

    if v_lead.status = 'open' and v_stage.system_key in ('unpaid', 'partial') then
      v_target := case when v_lead.paid_cents >= v_lead.total_cents then 'paid' else 'partial' end;
      if v_target <> v_stage.system_key then
        select * into v_stage from pipeline_stages where system_key = v_target;
        update leads
        set stage_id = v_stage.id,
            position = crm_next_position(v_stage.id)
        where id = p_lead_id;
      end if;
    end if;
  end if;

  insert into activity (contact_id, lead_id, author_id, kind, body)
  values (p_contact_id, p_lead_id, p_recorded_by, 'payment',
          'Payment received: ' || p_kind || ' $' || to_char(p_amount_cents / 100.0, 'FM999,999,990.00'));

  return true;
end $$;

-- Customer backed out: off the board, onto Follow-ups, with a required note.
create function crm_move_to_follow_up(p_lead_id uuid, p_note text, p_author uuid) returns void
language plpgsql as $$
declare
  v_contact uuid;
begin
  if coalesce(trim(p_note), '') = '' then
    raise exception 'A note is required';
  end if;

  update leads set status = 'follow_up', closed_at = now(), close_note = trim(p_note)
  where id = p_lead_id and status = 'open'
  returning contact_id into v_contact;

  if v_contact is null then
    raise exception 'Lead is not on the board';
  end if;

  insert into activity (contact_id, lead_id, author_id, kind, body)
  values (v_contact, p_lead_id, p_author, 'follow_up', trim(p_note));
end $$;

-- Job done: required note, lead closes, contact becomes (or stays) a customer.
create function crm_complete_lead(p_lead_id uuid, p_note text, p_author uuid) returns void
language plpgsql as $$
declare
  v_contact uuid;
begin
  if coalesce(trim(p_note), '') = '' then
    raise exception 'A note is required';
  end if;

  update leads set status = 'completed', closed_at = now(), close_note = trim(p_note)
  where id = p_lead_id
    and status = 'open'
    and stage_id = (select id from pipeline_stages where system_key = 'installed')
  returning contact_id into v_contact;

  if v_contact is null then
    raise exception 'Only an open lead in Installed can be completed';
  end if;

  update contacts set customer_since = coalesce(customer_since, now()) where id = v_contact;

  insert into activity (contact_id, lead_id, author_id, kind, body)
  values (v_contact, p_lead_id, p_author, 'completed', trim(p_note));
end $$;

-- A follow-up wants service again: back on the board in the chosen stage.
create function crm_reopen_lead(p_lead_id uuid, p_stage_id uuid, p_author uuid) returns void
language plpgsql as $$
declare
  v_contact uuid;
begin
  update leads
  set status = 'open', stage_id = p_stage_id, closed_at = null, close_note = null,
      position = crm_next_position(p_stage_id)
  where id = p_lead_id and status = 'follow_up'
  returning contact_id into v_contact;

  if v_contact is null then
    raise exception 'Lead is not in Follow-ups';
  end if;

  insert into activity (contact_id, lead_id, author_id, kind, body)
  values (v_contact, p_lead_id, p_author, 'reopened', 'Moved back to Leads');
end $$;

-- Overview numbers for a time range (null start = all time). Completed and
-- lost count by when the lead closed; still_open counts leads that came in
-- during the range and are still on the board.
create function crm_stats(p_from timestamptz, p_to timestamptz)
returns table (completed bigint, lost bigint, still_open bigint, money_cents bigint, money_by_kind jsonb)
language sql stable as $$
  select
    (select count(*) from leads where status = 'completed'
       and (p_from is null or closed_at >= p_from) and closed_at < p_to),
    (select count(*) from leads where status = 'follow_up'
       and (p_from is null or closed_at >= p_from) and closed_at < p_to),
    (select count(*) from leads where status = 'open'
       and (p_from is null or created_at >= p_from) and created_at < p_to),
    (select coalesce(sum(amount_cents), 0) from payments
       where (p_from is null or created_at >= p_from) and created_at < p_to),
    (select coalesce(jsonb_object_agg(kind, total), '{}'::jsonb) from (
       select kind, sum(amount_cents) as total from payments
       where (p_from is null or created_at >= p_from) and created_at < p_to
       group by kind) k);
$$;

-- ─── Lock it down ───────────────────────────────────────────────────────────
alter table crm_users       enable row level security;
alter table contractors     enable row level security;
alter table settings        enable row level security;
alter table pipeline_stages enable row level security;
alter table contacts        enable row level security;
alter table leads           enable row level security;
alter table payments        enable row level security;
alter table activity        enable row level security;

revoke execute on function crm_next_position(uuid) from public, anon, authenticated;
revoke execute on function crm_record_payment(uuid, uuid, integer, text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function crm_move_to_follow_up(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function crm_complete_lead(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function crm_reopen_lead(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function crm_stats(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function crm_next_position(uuid) to service_role;
grant execute on function crm_record_payment(uuid, uuid, integer, text, text, text, text, uuid) to service_role;
grant execute on function crm_move_to_follow_up(uuid, text, uuid) to service_role;
grant execute on function crm_complete_lead(uuid, text, uuid) to service_role;
grant execute on function crm_reopen_lead(uuid, uuid, uuid) to service_role;
grant execute on function crm_stats(timestamptz, timestamptz) to service_role;
