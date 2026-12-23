-- Shipments marked as sent. A delivery is one arrival of a product on a
-- customer; until it has a row here it stays on the ship list (overdue once
-- its ship date passes).

create table shipments (
  id                   uuid primary key default gen_random_uuid(),
  customer_product_id  uuid not null references customer_products (id) on delete cascade,
  arrival              date not null,
  shipped_at           timestamptz not null default now(),
  shipped_by           uuid references crm_users (id) on delete set null,
  unique (customer_product_id, arrival)
);

alter table shipments enable row level security;
revoke all on shipments from anon, authenticated;
grant select, insert, update, delete on shipments to service_role;
