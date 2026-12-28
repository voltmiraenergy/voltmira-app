// lib/quoteCopy.js: what a copy of a quote takes from the original. Pure.
//
// A list of what to leave out grew a hole with every new column: a copy carried the original's service link (the client of the first job could
// report a problem on the second), its connection date, its typed introduction addressed to someone else, its calendar and its invoice
// figures (2026-12-28). This is the list of what a copy does take: the client, the home, their use, and the system. A column added later
// stays with the original until it is named here.
export const COPIED = [
  "company_id", "owner_id", "client_name", "client_email", "client_phone", "client_lang", "client_kind", "client_profile", "address", "lat", "lon", "market", "show_raion",
  "kw", "price", "cons", "batt", "batt_kwh", "use_monthly", "cons_monthly", "tariff_mode", "loan_monthly", "yield_per_kwp", "monthly_yield_shape",
  "options", "bom", "site_design", "ua_plan", "offer_currency", "offer_price", "pay_schedule", "notes",
];

/** The new draft's row (without its title). A column this database does not have is not in `p`, so it is not sent either. */
export function copyOfQuote(p) {
  const row = {};
  for (const k of COPIED) if (k in (p || {})) row[k] = p[k];
  return { ...row, status: "draft", install_progress: {} };
}
