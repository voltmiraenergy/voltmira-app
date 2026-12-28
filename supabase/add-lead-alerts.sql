-- add-lead-alerts.sql
-- The new-lead alert (lib/leadAlert.js): the installer hears of a new lead the moment it arrives.
--
-- 1. companies.notify_leads: the email to the workspace owner (Settings, Notifications). It starts from the
--    call-request switch, which the estimate page's lead email followed until now, so nobody who switched those
--    emails off starts getting new ones.
-- 2. lead_alert_chats: each team member's own Telegram chat with VoltMira's alerts bot (TELEGRAM_ALERT_BOT_TOKEN).
--    RLS on with NO policies: only the server (service role) reads or writes it. Team members can read each
--    other's profiles, so the chat ids are kept here instead of on profiles.
-- Safe to re-run. Until it runs, the email follows the call-request switch and Telegram cannot be connected.

alter table companies add column if not exists notify_leads boolean;
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'companies' and column_name = 'notify_calls') then
    execute 'update companies set notify_leads = coalesce(notify_calls, true) where notify_leads is null';
  else
    execute 'update companies set notify_leads = true where notify_leads is null';
  end if;
end $$;
alter table companies alter column notify_leads set default true;
alter table companies alter column notify_leads set not null;

create table if not exists lead_alert_chats (
  profile_id   uuid primary key references profiles(id) on delete cascade,
  company_id   uuid not null references companies(id) on delete cascade,
  chat_id      text not null,
  tg_username  text not null default '',
  created_at   timestamptz not null default now()
);
create index if not exists lead_alert_chats_company_idx on lead_alert_chats(company_id);
create index if not exists lead_alert_chats_chat_idx on lead_alert_chats(chat_id);
alter table lead_alert_chats enable row level security;

-- Check (read-only):
--   select count(*) filter (where notify_leads) as email_on, count(*) as companies from companies;
--   select count(*) from lead_alert_chats;
