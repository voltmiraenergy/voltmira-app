// lib/confidence.js — how much evidence stands behind an analysis, in words.
//
// Not a probability and never a percentage: it counts what we were given (bills, roof direction, a precise place, a complete offer)
// and names what would raise it. The same rule serves the quick estimate and the quote check, so the two can never rate the same
// evidence differently. Pure, no I/O.

/** Weights: what each kind of evidence is worth. Twelve is the most any analysis can collect. */
const BILLS = (n) => (n >= 12 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0);
const OFFER = (n) => (n >= 6 ? 2 : n >= 3 ? 1 : 0);

export const LEVELS = ["insufficient", "low", "moderate", "high"];

/**
 * @param {object} f what is known
 * @param {number}  [f.billMonths]       months of electricity bills behind the consumption (preferred)
 * @param {number}  [f.bills]            electricity bills, when only a count is known (taken as months)
 * @param {"measured"|"estimated"} [f.profile] whether the year's consumption profile is measured from bills or estimated
 * @param {boolean} [f.hourly]           hourly or smart-meter consumption given
 * @param {boolean} [f.orientationKnown] the roof direction and tilt were stated, not assumed
 * @param {"house"|"street"|"area"|null} [f.place] how exact the location is
 * @param {boolean} [f.equipmentVerified] panels and inverter checked against datasheets
 * @param {boolean} [f.tariffSpecific]   the supplier's own tariff, not the market default
 * @param {number}  [f.offerItems]       how many of the six things an offer should state are present (0 to 6)
 * @returns {{ level: "insufficient"|"low"|"moderate"|"high", points: number, have: string[], improve: string[],
 *   basis: string[], billMonths: number }} `basis` names what the level rests on, for a sentence like "based on one electricity bill
 *   and an estimated consumption profile": one of bills_none, bills_one, bills_some, bills_year, then profile_estimated or profile_measured
 */
export function analysisConfidence(f = {}) {
  const have = [], improve = [];
  let points = 0;
  const add = (n, key, ok) => { if (ok) { points += n; have.push(key); } else improve.push(key); };

  const bills = Number(f.billMonths ?? f.bills) || 0;
  if (bills > 0) { points += BILLS(bills); have.push(bills >= 12 ? "bills_12" : bills >= 3 ? "bills_few" : "bills_1"); }
  if (bills < 12) improve.push("bills_12");
  const measured = f.profile ? f.profile === "measured" : bills >= 12;
  const basis = [bills <= 0 ? "bills_none" : bills >= 12 ? "bills_year" : bills === 1 ? "bills_one" : "bills_some", measured ? "profile_measured" : "profile_estimated"];
  add(2, "hourly", !!f.hourly);
  add(1, "orientation", !!f.orientationKnown);
  add(1, "place", f.place === "house" || f.place === "street");
  add(2, "equipment", !!f.equipmentVerified);
  add(1, "tariff", !!f.tariffSpecific);
  const items = Number(f.offerItems) || 0;
  if (items > 0 || f.offerItems != null) {
    points += OFFER(items);
    if (items >= 6) have.push("offer_complete"); else improve.push("offer_complete");
  }

  const level = points >= 9 ? "high" : points >= 5 ? "moderate" : points >= 2 ? "low" : "insufficient";
  return { level, points, have, improve, basis, billMonths: bills };
}
