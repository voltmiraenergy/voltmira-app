-- supabase/consumer/001_my_voltmira.sql
-- My VoltMira: a consumer's account, their properties, their saved analyses and the metadata of their reports.
--
-- RUN THIS ONLY IN THE CONSUMER STAGING PROJECT'S SQL EDITOR (docs/ENVIRONMENTS.md). NEVER in the live installer project
-- (reference grtx...). It creates objects of its own and touches nothing that exists: no table is dropped or altered outside
-- these four, nothing is deleted. It is safe to run twice. Postgres 15 or later (Supabase's default) is required for the
-- "on delete set null (column)" foreign keys.
--
-- THE MODEL. Every row belongs to one signed-in person (owner_id = auth.uid()). Row level security lets that person, and nobody
-- else, read and change it; the anon role gets nothing at all. The application never uses a service-role key for any of this: it
-- talks to the database AS the signed-in person, with that person's own token, so these policies are the real authorization,
-- not a filter written in the app. A bug in the app cannot read another person's row because the database will not return it.
--
--   consumer_profiles  one row per person: their language. The e-mail address lives in Supabase Auth, not here.
--   properties         what a person owns and wants analysed (a home, a business, a farm, a commercial building).
--   analyses           a SAVED, confirmed analysis: its inputs, results, findings, confidence, assumptions and sources, exactly
--                      as the engine produced them. The snapshot is immutable: only the title and the property link can change.
--   reports            metadata of a professional report. Created only by the server after a real purchase (no payment exists
--                      yet); a person can read theirs and cannot create, change or delete one.
--
-- WHAT IS NOT HERE: uploaded documents (nothing is stored; a private bucket comes with document storage), payments, installers.

begin;

-- ------------------------------------------------------------------ helpers
create or replace function public.vm_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- A person may hold at most N rows of a table (the number is the trigger's argument): nobody can fill the project with data.
create or replace function public.vm_limit_rows() returns trigger language plpgsql as $$
declare
  cap integer := tg_argv[0]::integer;
  n integer;
begin
  execute format('select count(*) from %I.%I where owner_id = $1', tg_table_schema, tg_table_name) into n using new.owner_id;
  if n >= cap then
    raise exception 'limit_reached' using errcode = 'P0001', hint = tg_table_name;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------------ consumer_profiles
create table if not exists public.consumer_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  lang text not null default 'ro' check (lang in ('ro', 'en', 'ru')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ properties
create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null check (category in ('residential', 'business', 'farm', 'commercial')),
  location_text text check (location_text is null or char_length(location_text) <= 200),
  -- a yearly figure and where it came from; both or neither (a property profile is NOT an energy certificate)
  annual_kwh numeric(12, 1) check (annual_kwh is null or (annual_kwh > 0 and annual_kwh <= 50000000)),
  consumption_source text check (consumption_source is null or consumption_source in ('user_entered', 'from_bills', 'from_analysis')),
  -- small objects with an allow-list of keys checked by the application (lib/my/validate.js); the database bounds type and size
  characteristics jsonb not null default '{}'::jsonb check (jsonb_typeof(characteristics) = 'object' and octet_length(characteristics::text) <= 4096),
  equipment jsonb not null default '{}'::jsonb check (jsonb_typeof(equipment) = 'object' and octet_length(equipment::text) <= 4096),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint properties_consumption_pair check ((annual_kwh is null) = (consumption_source is null)),
  constraint properties_id_owner unique (id, owner_id)
);
create index if not exists properties_owner_created on public.properties (owner_id, created_at desc);

-- ------------------------------------------------------------------ analyses
create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id uuid,
  kind text not null check (kind in ('discover', 'verify', 'compare')),
  title text check (title is null or char_length(btrim(title)) between 1 and 120),
  inputs jsonb not null check (jsonb_typeof(inputs) = 'object'),
  results jsonb not null check (jsonb_typeof(results) = 'object'),
  findings jsonb not null default '[]'::jsonb check (jsonb_typeof(findings) = 'array'),
  confidence jsonb not null default '{}'::jsonb check (jsonb_typeof(confidence) = 'object'),
  assumptions jsonb not null default '[]'::jsonb check (jsonb_typeof(assumptions) = 'array'),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  -- a few numbers and words for lists and cards, so a list never has to open the whole snapshot
  summary jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object' and octet_length(summary::text) <= 8192),
  method_version text not null check (char_length(method_version) between 1 and 200),
  schema_version integer not null default 1,
  -- sha-256 of the server's attestation of this exact result: saving the same result twice is a no-op, an interrupted save can be retried
  attest_id text not null check (attest_id ~ '^[0-9a-f]{64}$'),
  supersedes_id uuid,
  created_at timestamptz not null default now(),
  constraint analyses_id_owner unique (id, owner_id),
  constraint analyses_once unique (owner_id, attest_id),
  -- the property and the older version must be the SAME person's: the key includes the owner, so no policy can be forgotten
  constraint analyses_property_owner foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete set null (property_id),
  constraint analyses_supersedes_owner foreign key (supersedes_id, owner_id) references public.analyses (id, owner_id) on delete set null (supersedes_id),
  constraint analyses_size check (octet_length(inputs::text) + octet_length(results::text) + octet_length(findings::text) + octet_length(confidence::text) + octet_length(assumptions::text) + octet_length(sources::text) <= 600000)
);
create index if not exists analyses_owner_created on public.analyses (owner_id, created_at desc);
create index if not exists analyses_property on public.analyses (property_id) where property_id is not null;

-- ------------------------------------------------------------------ reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  analysis_id uuid not null,
  type text not null check (type in ('verification', 'comparison')),
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  -- the payment reference of the purchase that unlocks this report, and the private storage path of its document.
  -- Set by the server only; a browser can neither write nor read a path it was not given.
  entitlement_ref text,
  storage_ref text,
  created_at timestamptz not null default now(),
  constraint reports_analysis_owner foreign key (analysis_id, owner_id) references public.analyses (id, owner_id) on delete cascade
);
create index if not exists reports_owner_created on public.reports (owner_id, created_at desc);

-- ------------------------------------------------------------------ triggers
drop trigger if exists consumer_profiles_touch on public.consumer_profiles;
create trigger consumer_profiles_touch before update on public.consumer_profiles for each row execute function public.vm_touch();
drop trigger if exists properties_touch on public.properties;
create trigger properties_touch before update on public.properties for each row execute function public.vm_touch();
drop trigger if exists properties_cap on public.properties;
create trigger properties_cap before insert on public.properties for each row execute function public.vm_limit_rows(25);
drop trigger if exists analyses_cap on public.analyses;
create trigger analyses_cap before insert on public.analyses for each row execute function public.vm_limit_rows(300);

-- ------------------------------------------------------------------ privileges
-- Supabase gives every new table to anon, authenticated and service_role by default. Take it all back, then give the signed-in
-- person only what they need. anon (a visitor with no sign-in) gets nothing: there is no public read of any of this.
revoke all on table public.consumer_profiles, public.properties, public.analyses, public.reports from public, anon, authenticated;

grant select, insert, delete on table public.consumer_profiles to authenticated;
grant update (lang) on table public.consumer_profiles to authenticated;

grant select, insert, delete on table public.properties to authenticated;
grant update (name, category, location_text, annual_kwh, consumption_source, characteristics, equipment) on table public.properties to authenticated;

grant select, insert, delete on table public.analyses to authenticated;
grant update (title, property_id) on table public.analyses to authenticated;   -- the snapshot itself is immutable

grant select on table public.reports to authenticated;                         -- created and changed by the server only

-- ------------------------------------------------------------------ row level security
alter table public.consumer_profiles enable row level security;
alter table public.properties enable row level security;
alter table public.analyses enable row level security;
alter table public.reports enable row level security;

-- (select auth.uid()) is evaluated once per statement, not once per row
drop policy if exists profiles_select on public.consumer_profiles;
create policy profiles_select on public.consumer_profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists profiles_insert on public.consumer_profiles;
create policy profiles_insert on public.consumer_profiles for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists profiles_update on public.consumer_profiles;
create policy profiles_update on public.consumer_profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop policy if exists profiles_delete on public.consumer_profiles;
create policy profiles_delete on public.consumer_profiles for delete to authenticated using (id = (select auth.uid()));

drop policy if exists properties_select on public.properties;
create policy properties_select on public.properties for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists properties_insert on public.properties;
create policy properties_insert on public.properties for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists properties_update on public.properties;
create policy properties_update on public.properties for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists properties_delete on public.properties;
create policy properties_delete on public.properties for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists analyses_select on public.analyses;
create policy analyses_select on public.analyses for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists analyses_insert on public.analyses;
create policy analyses_insert on public.analyses for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists analyses_update on public.analyses;
create policy analyses_update on public.analyses for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists analyses_delete on public.analyses;
create policy analyses_delete on public.analyses for delete to authenticated using (owner_id = (select auth.uid()));

-- reports: read your own. There is deliberately no insert, update or delete policy: nothing a browser sends can create or unlock one.
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated using (owner_id = (select auth.uid()));

-- ------------------------------------------------------------------ deleting your data
-- Both run as the caller (delete_my_data) or as a narrowly written definer (delete_my_account) and can only ever act on auth.uid().

-- Empties the person's properties and analyses (their reports go with the analyses, by the foreign key). The account stays.
create or replace function public.delete_my_data() returns void language sql security invoker set search_path = '' as $$
  delete from public.analyses where owner_id = (select auth.uid());
  delete from public.properties where owner_id = (select auth.uid());
$$;

-- Deletes the person's sign-in itself; every row above goes with it through the on delete cascade keys.
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  delete from auth.users where id = (select auth.uid());
end $$;

revoke all on function public.delete_my_data() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_data() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
-- the helpers are for triggers only
revoke all on function public.vm_touch() from public, anon, authenticated;
revoke all on function public.vm_limit_rows() from public, anon, authenticated;

commit;
