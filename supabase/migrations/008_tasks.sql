-- Tasks: a to-do list, worked through by due date. A task can point at a
-- customer, the job it was added from, and products. assigned_to null means
-- everyone sees it; otherwise only that user does (the app enforces this).

create table tasks (
  id            uuid primary key default gen_random_uuid(),
  due_date      date not null,
  note          text not null check (length(trim(note)) > 0),
  -- If the user is removed, their tasks go to everyone instead of vanishing.
  assigned_to   uuid references crm_users (id) on delete set null,
  contact_id    uuid references contacts (id) on delete set null,
  lead_id       uuid references leads (id) on delete set null,
  created_by    uuid references crm_users (id) on delete set null,
  created_at    timestamptz not null default now(),
  completed_at  timestamptz,
  completed_by  uuid references crm_users (id) on delete set null
);

create index tasks_open_by_due on tasks (due_date) where completed_at is null;
create index tasks_contact on tasks (contact_id);
create index tasks_lead on tasks (lead_id);

create table task_products (
  task_id     uuid not null references tasks (id) on delete cascade,
  product_id  uuid not null references products (id) on delete cascade,
  primary key (task_id, product_id)
);

alter table tasks enable row level security;
alter table task_products enable row level security;
revoke all on tasks, task_products from anon, authenticated;
grant select, insert, update, delete on tasks, task_products to service_role;
