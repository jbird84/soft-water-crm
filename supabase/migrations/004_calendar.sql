-- Calendar: products a customer receives, and customers from Scheduled on.

-- ─── A contact becomes a customer once a job reaches Scheduled ──────────────
-- Any stage at or after Scheduled on the board counts, so a stage added
-- between Scheduled and Installed does too. Completing a job still sets it
-- (crm_complete_lead), and it's never cleared once set.
create function crm_mark_customer() returns trigger
language plpgsql as $$
begin
  if new.status = 'open'
     and (select position from pipeline_stages where id = new.stage_id)
         >= (select position from pipeline_stages where system_key = 'scheduled') then
    update contacts set customer_since = now() where id = new.contact_id and customer_since is null;
  end if;
  return new;
end $$;

create trigger leads_mark_customer after insert or update of stage_id, status on leads
  for each row execute function crm_mark_customer();

-- Jobs already scheduled or installed
update contacts c set customer_since = now()
where c.customer_since is null
  and exists (
    select 1 from leads l join pipeline_stages s on s.id = l.stage_id
    where l.contact_id = c.id and l.status = 'open'
      and s.position >= (select position from pipeline_stages where system_key = 'scheduled')
  );

-- ─── Products on a customer ─────────────────────────────────────────────────
-- first_arrival is when it should reach the customer: the only delivery for a
-- one-time product, the first of the series for a repeating one (then every
-- product.interval_months). It ships 14 days before each arrival. Cancelling
-- sets cancelled_at, which takes it off the calendar and the ship list.
create table customer_products (
  id             uuid primary key default gen_random_uuid(),
  contact_id     uuid not null references contacts (id) on delete cascade,
  product_id     uuid not null references products (id) on delete restrict,
  quantity       integer not null default 1 check (quantity between 1 and 99),
  first_arrival  date not null,
  note           text,
  created_by     uuid references crm_users (id) on delete set null,
  cancelled_at   timestamptz,
  created_at     timestamptz not null default now()
);

create index customer_products_contact_idx on customer_products (contact_id);
create index customer_products_active_idx on customer_products (first_arrival) where cancelled_at is null;

alter table customer_products enable row level security;
revoke all on customer_products from anon, authenticated;
grant select, insert, update, delete on customer_products to service_role;

-- Timeline entries for adding and cancelling products
alter table activity drop constraint activity_kind_check;
alter table activity add constraint activity_kind_check
  check (kind in ('note', 'created', 'stage', 'follow_up', 'reopened', 'completed', 'payment', 'assigned', 'product'));
