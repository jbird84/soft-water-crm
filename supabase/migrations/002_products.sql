-- Products: one-time items (a filter) and repeating ones (salt every month).
-- Customer subscriptions and the ship list build on this in a later migration.

create table products (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  description     text not null default '',
  price_cents     integer not null check (price_cents >= 0),
  -- one_time, or repeating every N months (customers choose quantity)
  billing         text not null default 'one_time' check (billing in ('one_time', 'recurring')),
  interval_months integer check (interval_months between 1 and 24),
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check ((billing = 'recurring') = (interval_months is not null))
);

create trigger products_touch before update on products
  for each row execute function touch_updated_at();

alter table products enable row level security;
