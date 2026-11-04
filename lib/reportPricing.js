// lib/reportPricing.js — what VoltMira's one-time reports cost, in one place.
//
// VoltMira is an independent energy advisor: the estimate and the basic offer check are free, a complete offer verification is
// one purchase, comparing up to three offers is another. They are one-time purchases (never a subscription) and nothing here is
// a commission. The homepage's pricing cards and FAQ are checked against these numbers (lib/landing.test.js), so a price change
// that misses the page fails there.
//
// The reports are not on sale yet: CHECKOUT_OPEN is false until a payment provider is integrated and tested, and paid access is
// to be granted only after a payment is confirmed on the server. Until then the page says "opens soon".
export const REPORT_CURRENCY = "MDL";

export const REPORTS = {
  offer: { id: "offer_report", priceMdl: 299, maxOffers: 1 },
  compare: { id: "compare_report", priceMdl: 499, maxOffers: 3 },
};

export const CHECKOUT_OPEN = false;
