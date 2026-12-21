-- add-offer-price.sql
-- The installer's own price for ONE offer (2026-12-20). A quote's price used to come only from the system
-- size and the rate in Settings (kW x EUR/kW + battery), so the first discount meant changing a setting for
-- every client. The Price step of the quote editor now takes a price for this client; the engine uses it as
-- the contract value (everything included), the proposal snapshot freezes it, and the client's offer, its PDF
-- and the lists follow it (lib/quoteInput.js offerPriceInput).
--
-- Stored in EUR, like every amount the engine reads. Null means "follow the rate in Settings", so every
-- existing quote stays exactly as it is. Until this runs, the editor still works: the price drives the
-- editor's numbers in memory, the autosave leaves the column out (lib/projectSave.js) and the Price step
-- says the price is not kept yet. Idempotent.

alter table projects add column if not exists offer_price numeric;

alter table projects drop constraint if exists projects_offer_price_check;
alter table projects add constraint projects_offer_price_check
  check (offer_price is null or (offer_price > 0 and offer_price < 100000000));
