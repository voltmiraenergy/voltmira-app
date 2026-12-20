-- supabase/consumer/002_my_home.sql
-- My VoltMira, the home after the check: the bills a person pays, what their panels produce, the file of their equipment, and where each
-- question to the installer stands.
--
-- RUN THIS ONLY IN THE CONSUMER STAGING PROJECT'S SQL EDITOR (or the local look-alike, which runs it by itself), AFTER 001_my_voltmira.sql.
-- NEVER in the live installer project (reference grtx...). It creates four tables of its own and touches nothing that exists: no table is
-- dropped or altered outside these four, nothing is deleted. It is safe to run twice. It reuses 001's helpers (vm_touch, vm_limit_rows).
--
-- THE MODEL is 001's: every row belongs to one signed-in person (owner_id = auth.uid()), row level security lets that person and nobody else
-- read and change it, anon gets nothing, and the application talks to the database AS the person. Each row hangs off the person's OWN property
-- or analysis through a key that includes the owner, so a row can never point at someone else's property, and it goes when its property or
-- analysis goes (delete_my_data and delete_my_account need no change: the cascades carry these rows with them).
--
--   home_bills        one electricity bill a month per property: the kWh and the amount paid, as the person reads them off the bill
--   home_readings     one production reading a month per property: the kWh the panels made, as the person reads them off the meter or app
--   home_items        the home energy file: each piece of equipment, its serial, its dates and who installed it. NO documents are stored
--   question_states   where each question of a saved offer check stands: asked, answered, settled, with the installer's answer in a line
--
-- WHAT IS NOT HERE: documents or photos (nothing is uploaded), reminders sent by e-mail (they wait for a real mail service), any installer data.

begin;

-- ------------------------------------------------------------------ home_bills
create table if not exists public.home_bills (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id uuid not null,
  -- the month the bill is for, as its first day
  month date not null check (extract(day from month) = 1 and month >= date '2000-01-01' and month <= date '2100-12-01'),
  kwh numeric(10, 1) not null check (kwh >= 0 and kwh <= 1000000),
  amount numeric(12, 2) not null check (amount >= 0 and amount <= 10000000),
  currency text not null default 'MDL' check (currency in ('MDL', 'RON', 'EUR')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_bills_property_owner foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  constraint home_bills_once unique (property_id, month)
);
create index if not exists home_bills_owner on public.home_bills (owner_id, month desc);

-- ------------------------------------------------------------------ home_readings
create table if not exists public.home_readings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id uuid not null,
  month date not null check (extract(day from month) = 1 and month >= date '2000-01-01' and month <= date '2100-12-01'),
  kwh numeric(10, 1) not null check (kwh >= 0 and kwh <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_readings_property_owner foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade,
  constraint home_readings_once unique (property_id, month)
);
create index if not exists home_readings_owner on public.home_readings (owner_id, month desc);

-- ------------------------------------------------------------------ home_items
create table if not exists public.home_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id uuid not null,
  kind text not null check (kind in ('panels', 'inverter', 'battery', 'meter', 'mounting', 'other')),
  maker text check (maker is null or char_length(maker) <= 80),
  model text check (model is null or char_length(model) <= 120),
  serial text check (serial is null or char_length(serial) <= 120),
  qty integer check (qty is null or (qty >= 1 and qty <= 10000)),
  installed_on date check (installed_on is null or (installed_on >= date '1990-01-01' and installed_on <= date '2100-12-31')),
  warranty_until date check (warranty_until is null or (warranty_until >= date '1990-01-01' and warranty_until <= date '2125-12-31')),
  next_service date check (next_service is null or (next_service >= date '1990-01-01' and next_service <= date '2100-12-31')),
  installer text check (installer is null or char_length(installer) <= 120),
  installer_contact text check (installer_contact is null or char_length(installer_contact) <= 160),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_items_property_owner foreign key (property_id, owner_id) references public.properties (id, owner_id) on delete cascade
);
create index if not exists home_items_owner on public.home_items (owner_id, property_id);

-- ------------------------------------------------------------------ question_states
create table if not exists public.question_states (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  analysis_id uuid not null,
  -- the question's code in the saved check (q_itemised, q_battery_usable, ...)
  code text not null check (code ~ '^q_[a-z0-9_]{1,60}$'),
  status text not null check (status in ('asked', 'answered', 'settled')),
  answer text check (answer is null or char_length(answer) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint question_states_analysis_owner foreign key (analysis_id, owner_id) references public.analyses (id, owner_id) on delete cascade,
  constraint question_states_once unique (analysis_id, code)
);
create index if not exists question_states_owner on public.question_states (owner_id, analysis_id);

-- ------------------------------------------------------------------ triggers
drop trigger if exists home_bills_touch on public.home_bills;
create trigger home_bills_touch before update on public.home_bills for each row execute function public.vm_touch();
drop trigger if exists home_readings_touch on public.home_readings;
create trigger home_readings_touch before update on public.home_readings for each row execute function public.vm_touch();
drop trigger if exists home_items_touch on public.home_items;
create trigger home_items_touch before update on public.home_items for each row execute function public.vm_touch();
drop trigger if exists question_states_touch on public.question_states;
create trigger question_states_touch before update on public.question_states for each row execute function public.vm_touch();

-- a person's rows are bounded: 25 properties x 4 years of months, 300 pieces of equipment, the questions of 300 checks
drop trigger if exists home_bills_cap on public.home_bills;
create trigger home_bills_cap before insert on public.home_bills for each row execute function public.vm_limit_rows(1200);
drop trigger if exists home_readings_cap on public.home_readings;
create trigger home_readings_cap before insert on public.home_readings for each row execute function public.vm_limit_rows(1200);
drop trigger if exists home_items_cap on public.home_items;
create trigger home_items_cap before insert on public.home_items for each row execute function public.vm_limit_rows(300);
drop trigger if exists question_states_cap on public.question_states;
create trigger question_states_cap before insert on public.question_states for each row execute function public.vm_limit_rows(3000);

-- ------------------------------------------------------------------ privileges
revoke all on table public.home_bills, public.home_readings, public.home_items, public.question_states from public, anon, authenticated;

grant select, insert, delete on table public.home_bills to authenticated;
grant update (kwh, amount, currency) on table public.home_bills to authenticated;

grant select, insert, delete on table public.home_readings to authenticated;
grant update (kwh) on table public.home_readings to authenticated;

grant select, insert, delete on table public.home_items to authenticated;
grant update (kind, maker, model, serial, qty, installed_on, warranty_until, next_service, installer, installer_contact, note) on table public.home_items to authenticated;

grant select, insert, delete on table public.question_states to authenticated;
grant update (status, answer) on table public.question_states to authenticated;

-- ------------------------------------------------------------------ row level security
alter table public.home_bills enable row level security;
alter table public.home_readings enable row level security;
alter table public.home_items enable row level security;
alter table public.question_states enable row level security;

drop policy if exists home_bills_select on public.home_bills;
create policy home_bills_select on public.home_bills for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists home_bills_insert on public.home_bills;
create policy home_bills_insert on public.home_bills for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists home_bills_update on public.home_bills;
create policy home_bills_update on public.home_bills for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists home_bills_delete on public.home_bills;
create policy home_bills_delete on public.home_bills for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists home_readings_select on public.home_readings;
create policy home_readings_select on public.home_readings for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists home_readings_insert on public.home_readings;
create policy home_readings_insert on public.home_readings for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists home_readings_update on public.home_readings;
create policy home_readings_update on public.home_readings for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists home_readings_delete on public.home_readings;
create policy home_readings_delete on public.home_readings for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists home_items_select on public.home_items;
create policy home_items_select on public.home_items for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists home_items_insert on public.home_items;
create policy home_items_insert on public.home_items for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists home_items_update on public.home_items;
create policy home_items_update on public.home_items for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists home_items_delete on public.home_items;
create policy home_items_delete on public.home_items for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists question_states_select on public.question_states;
create policy question_states_select on public.question_states for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists question_states_insert on public.question_states;
create policy question_states_insert on public.question_states for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists question_states_update on public.question_states;
create policy question_states_update on public.question_states for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists question_states_delete on public.question_states;
create policy question_states_delete on public.question_states for delete to authenticated using (owner_id = (select auth.uid()));

commit;
