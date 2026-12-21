// lib/newQuote.js: what every new quote starts with, whatever made it (New quote, a template, a lead, an offline draft, a Studio job,
// the example projects, the demo). Batch 14, 2026-12-07.
//
// The monthly loan payment starts at 0. The database's own default for projects.loan_monthly is 118 (supabase/schema.sql, an early
// placeholder that is not changed here: no schema changes), and every quote created without naming the column took it, so an offer
// nobody had put a loan on showed the client "Rata lunară 118 €" and a monthly saving net of that made-up payment. The installer types
// the client's real payment in the editor's Price step when there is one; the client's offer shows it only while OFFER_FINANCING is on
// (lib/proposalPublic.js).
export const NEW_QUOTE_DEFAULTS = Object.freeze({ loan_monthly: 0 });

// A quote started by hand (New quote, a lead that came with no size, an offline draft with no kW) opens empty: 0 kW, so the
// installer picks the system for this client instead of sending the 6 kW the database used to fill in (supabase/schema.sql
// default, unchanged). The editor reads 0 kW as "choose the system", the summary shows no price, and the offer cannot be sent
// until the system has a size (lib/actions.js "no_system"). Templates and leads with a size keep theirs.
export const BLANK_QUOTE = Object.freeze({ kw: 0 });
