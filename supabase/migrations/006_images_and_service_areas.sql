-- Photos on products, contractors and users; contractor service areas;
-- well-water jobs.

-- ─── Images ─────────────────────────────────────────────────────────────────
-- Public bucket: files are named by random ids, and only the CRM's server
-- (service role) can upload or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

alter table products add column image_path text;
alter table contractors add column image_path text;
alter table crm_users add column image_path text;

-- ─── Where contractors work ─────────────────────────────────────────────────
-- Home ZIP (city, state and map point filled in from it) and how many miles
-- they'll travel. well_installs: can they install a softener on well water.
alter table contractors
  add column zip           text,
  add column city          text,
  add column state         text,
  add column latitude      double precision,
  add column longitude     double precision,
  add column radius_miles  integer check (radius_miles between 1 and 500),
  add column well_installs boolean not null default false;

-- ZIP code lookups, saved so each ZIP is only looked up once.
create table zip_codes (
  zip        text primary key,
  city       text not null,
  state      text not null,
  latitude   double precision not null,
  longitude  double precision not null
);

alter table zip_codes enable row level security;
revoke all on zip_codes from anon, authenticated;
grant select, insert, update, delete on zip_codes to service_role;

-- ─── Jobs on well water need a contractor who does well installs ───────────
alter table leads add column well_water boolean not null default false;
