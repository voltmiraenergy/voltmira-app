-- add-proposal-versions.sql
-- The client's offer, version by version (docs: MASTER PROMPT, phase 3). One paste: Supabase > SQL Editor > New query,
-- paste this whole file, Run. Safe to run again. Runs on its own: no other pending file is needed first.
-- Run it on a LOCAL or staging database first. Never on production before it has been checked there.
--
--   1. proposal_versions: every version of an offer exactly as the client was shown it. "Update the offer" adds a new
--      version instead of overwriting; the link stays the same. Rows are never changed or deleted by the app (no update
--      or delete policy): the record of what the client received and accepted stays as it was.
--   2. Every offer that already exists is recorded as the version the client sees now (its current snapshot, dated when
--      it was made or last refreshed), so an offer already signed keeps the exact version it was signed on.
--   3. Two more things recorded on an offer: the client downloaded the PDF ('pdf'), the client declined it ('decline').
--   4. projects.offer_intro: the installer's own short introduction for the offer (at most 600 characters).

-- 1. the versions
create table if not exists public.proposal_versions (
  id          bigint generated always as identity primary key,
  code        text not null references public.proposals(code) on delete cascade,
  company_id  uuid not null references public.companies(id) on delete cascade,
  version     int  not null check (version >= 1),
  snapshot    jsonb not null,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (code, version)
);
create index if not exists proposal_versions_code_idx on public.proposal_versions (code, version desc);

alter table public.proposal_versions enable row level security;
drop policy if exists proposal_versions_select on public.proposal_versions;
create policy proposal_versions_select on public.proposal_versions for select
  using (company_id = my_company_id());
drop policy if exists proposal_versions_insert on public.proposal_versions;
create policy proposal_versions_insert on public.proposal_versions for insert
  with check (company_id = my_company_id());
-- no update and no delete policy: a version, once recorded, is not changed from the app

-- 2. the offers already made are recorded as the version the client sees now: 1 for an offer made before versions, or
--    the number in its snapshot when it was updated while this table did not exist yet (the client already sees "-v2")
insert into public.proposal_versions (code, company_id, version, snapshot, created_at)
select p.code, p.company_id,
       greatest(1, coalesce(case when (p.snapshot->>'version') ~ '^[0-9]{1,6}$' then (p.snapshot->>'version')::int end, 1)),
       p.snapshot, p.created_at
from public.proposals p
where p.snapshot is not null
  and not exists (select 1 from public.proposal_versions v where v.code = p.code);

-- 3. the PDF downloaded, the offer declined (the kinds add-quote-fast.sql allows, plus these two)
alter table public.proposal_events drop constraint if exists proposal_events_kind_check;
alter table public.proposal_events add constraint proposal_events_kind_check
  check (kind in ('open', 'heartbeat', 'toggle_batt', 'accept', 'request', 'section', 'option', 'pdf', 'decline'));

-- 4. the installer's introduction
alter table public.projects add column if not exists offer_intro text;
alter table public.projects drop constraint if exists projects_offer_intro_check;
alter table public.projects add constraint projects_offer_intro_check
  check (offer_intro is null or char_length(offer_intro) <= 600);

-- Check it worked (optional):
--   select code, version, created_at from public.proposal_versions order by created_at desc limit 10;
--   select column_name from information_schema.columns where table_name = 'projects' and column_name = 'offer_intro';
