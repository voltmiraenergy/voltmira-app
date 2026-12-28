-- add-client-docs.sql
-- The documents an installer puts on the client's own page (lib/clientPapers.js, lib/clientDocActions.js): the
-- service contract and the handover act from the job's Documents, as the installer last edited them, with the day.
-- Shape: { "contract": { "text": "...", "at": "2026-12-23T10:00:00Z", "by": "<profile id>" }, "commissioning": { ... } }
-- Written by a signed-in team member through row security (the projects policies already scope it to their
-- workspace); read by the client's offer page with the service role, by the offer's code. Safe to re-run.
-- Until it runs, Documents says the button needs this update, and the client's page shows the signed offer only.

alter table projects add column if not exists client_docs jsonb;
