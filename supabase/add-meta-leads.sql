-- add-meta-leads.sql
-- Facebook and Instagram lead forms (lib/metaLeads.js, lib/metaServer.js, app/api/meta): a workspace connects its
-- Facebook pages from Settings, Notifications, and each new lead from their lead forms (and from the Instagram
-- account linked to the page) comes into Leads with the channel set.
--
-- 1. meta_pages: each connected page, the workspace it belongs to, and the page's token sealed with
--    CREDENTIALS_SECRET_KEY (lib/secretBox.js). A page belongs to one workspace at a time (the primary key).
-- 2. meta_lead_events: every lead Meta announced, by Meta's id only (no name, phone or answers), so a lead
--    delivered twice is saved once, and one that could not be read (the page's access taken back) is read when
--    the page is connected again.
-- Both: RLS on with NO policies, so only the server (service role) reads or writes them; a page's token never
-- reaches a browser. One paste in the SQL Editor. Safe to re-run. Until it runs, the card in Settings says it needs
-- this update and no Meta lead is saved.

create table if not exists meta_pages (
  page_id        text primary key,
  company_id     uuid not null references companies(id) on delete cascade,
  page_name      text not null default '',
  token_enc      text not null,
  connected_by   uuid references profiles(id) on delete set null,
  connected_at   timestamptz not null default now(),
  last_lead_at   timestamptz,
  broken_at      timestamptz,
  broken_reason  text
);
create index if not exists meta_pages_company_idx on meta_pages(company_id);
alter table meta_pages enable row level security;

create table if not exists meta_lead_events (
  leadgen_id   text primary key,
  page_id      text not null,
  company_id   uuid references companies(id) on delete cascade,
  lead_id      uuid references leads(id) on delete set null,
  status       text not null default 'working' check (status in ('working', 'saved', 'failed', 'unknown_page')),
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists meta_lead_events_page_idx on meta_lead_events(page_id, status, created_at desc);
alter table meta_lead_events enable row level security;

-- Check (read-only):
--   select count(*) from meta_pages;
--   select status, count(*) from meta_lead_events group by status;
