// lib/priceRange.js: the range an electricity price (EUR per kWh, the engine's `price`) must be in before an offer is made
// from it. Every saving on the offer is that price times the kWh the client stops buying, so a figure that is not a price
// for one kWh (a bill amount, a typo in lei: 3590 for 3.59) turns into millions of lei on the client's offer. The euro field
// in the editor already stops at 5; the lei field, the offer and its refresh check the same bound. Pure.
export const PRICE_MAX_EUR = 5;

/** True when the price is a plausible price for one kWh: above 0, at most PRICE_MAX_EUR. */
export function priceInRange(eur) {
  const v = Number(eur);
  return Number.isFinite(v) && v > 0 && v <= PRICE_MAX_EUR;
}
