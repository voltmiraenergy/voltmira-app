-- add-lead-callback.sql
-- A call-back date on a lead: the day the installer said they would ring the homeowner back ("call me after the
-- holidays"). Offers already carry one (projects.next_follow_up); this is the same for a lead. A due call-back
-- shows in the dashboard's "To do today" list; a planned one keeps the lead out of the "new lead, not called yet"
-- row until its day. A date, compared in Chisinau time like the offers' follow-ups (lib/dashboardMoves.js).
-- Until this runs, the lead editor saves everything else and says the date needs this file. Safe to run twice.

alter table leads add column if not exists callback_on date;

create index if not exists leads_company_callback_idx on leads(company_id, callback_on)
  where callback_on is not null;

-- verify:
--   select count(*) filter (where callback_on is not null) as with_callback from leads;
