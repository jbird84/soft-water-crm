-- ─── Blog writer for letsgoh2o.com ──────────────────────────────────────────
-- The CRM keeps a plan of keywords to write about, researches and drafts an
-- article for the next one three times a week (modules/blog), and an admin
-- approves each draft before it goes live on the website's /blog.

create table blog_keywords (
  id          uuid primary key default gen_random_uuid(),
  keyword     text not null check (btrim(keyword) <> ''),
  angle       text,                 -- the article idea: who it's for and what it answers
  priority    integer not null default 50,  -- higher is written sooner
  status      text not null default 'queued' check (status in ('queued', 'used', 'skipped')),
  source      text not null default 'plan' check (source in ('plan', 'manual')),
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);

create unique index blog_keywords_unique on blog_keywords (lower(btrim(keyword)));
create index blog_keywords_queue on blog_keywords (status, priority desc, created_at);

-- status: researching -> drafting -> draft (waiting for approval) -> published.
-- failed keeps the error so the next run can try again.
create table blog_posts (
  id                uuid primary key default gen_random_uuid(),
  keyword_id        uuid references blog_keywords (id) on delete set null,
  keyword           text not null,
  status            text not null default 'researching'
                    check (status in ('researching', 'drafting', 'draft', 'published', 'failed')),
  slug              text unique,
  title             text,
  meta_description  text,
  excerpt           text,
  body_md           text,
  faq               jsonb not null default '[]',   -- [{ question, answer }]
  sources           jsonb not null default '[]',   -- [{ title, url }]
  research          text,
  error             text,
  cost_cents        numeric(10, 2) not null default 0,  -- what the AI cost for this post
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  published_at      timestamptz
);

create index blog_posts_status on blog_posts (status, published_at desc);
create trigger blog_posts_touch before update on blog_posts
  for each row execute function touch_updated_at();

alter table blog_keywords enable row level security;
alter table blog_posts enable row level security;
revoke all on blog_keywords, blog_posts from anon, authenticated;
grant select, insert, update, delete on blog_keywords, blog_posts to service_role;

-- Open CRM pages refresh when the blog changes too (migration 009).
create trigger blog_keywords_changes after insert or update or delete on blog_keywords
  for each statement execute function crm_bump_changes();
create trigger blog_posts_changes after insert or update or delete on blog_posts
  for each statement execute function crm_bump_changes();
