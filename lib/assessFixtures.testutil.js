// Test fixtures for the assessment: an invented, internally consistent offer whose every field is confirmed, and a sun for an invented roof.
// Nothing here is a real proposal, a real person or a real maker's data. `*.testutil.js` is not matched by the `lib/*.test.js` test glob.
import { normalizeOffer, SCOPE_ITEMS } from "./offerModel.js";
import { registerFor } from "./tariffRegister.js";
import { systemOf } from "./assessCommon.js";

/** A confirmed field: read from the proposal and found in its quote, unless said otherwise. */
export const F = (value, o = {}) => ({
  value,
  source: o.kind === "user" ? { kind: "user", page: null, label: "", quote: "", check: null } : { kind: o.kind || "proposal", page: 1, label: "", quote: o.quote ?? String(value ?? ""), check: o.check || "verified" },
  confirmed: o.confirmed !== false,
});
/** The same value typed by the person. */
export const U = (value) => F(value, { kind: "user" });

const line = (id, category, maker, model, qty, rating, unit, price, extra = {}) => ({
  category, description: `${maker} ${model}`.trim(), maker, model, quantity: F(qty), unitRating: rating == null ? F(null) : F(rating), ratingUnit: unit,
  unitPrice: F(price), lineTotal: F(qty * price), warrantyYears: F(null), owned: false, page: 1, quote: `${qty} | ${maker} ${model} | ${price} | ${qty * price}`, ...extra,
});

const scope = (status = "included") => Object.fromEntries(SCOPE_ITEMS.map((k) => [k, { status, source: { kind: "proposal", page: 1, label: "", quote: `${k} included`, check: "verified" } }]));

/** 12 x 550 W panels (6.6 kWp), a 6 kW inverter, a 10.24 kWh battery, mounting and installation: 60,806 MDL before 20 % VAT, 72,967.20 with it. */
export function rawGoodOffer() {
  return {
    origin: "manual", currency: F("MDL"), vatIncluded: F(true), vatRatePct: F(20), topology: "hybrid",
    stated: { dcKwp: F(6.6), acKw: F(6), batteryKwhUsable: F(null), batteryKwhNominal: F(10.24), batteryPowerKw: F(null), priceTotal: F(72967.2) },
    lines: [
      line("L1", "panel", "Exemplu Solar", "ES-550M", 12, 550, "Wp", 1150.5),
      line("L2", "inverter", "Exemplu Power", "EP-6H", 1, 6, "kW", 14200),
      line("L3", "battery", "Exemplu Store", "ESB-10", 1, 10.24, "kWh", 21500),
      line("L4", "mounting", "", "", 1, null, "none", 6300),
      line("L5", "installation", "", "", 1, null, "none", 5000),
    ],
    claims: { annualKwh: F(8300), annualSavings: F(24900), paybackYears: F(4.9), selfConsumptionPct: F(null), tariffPerKwh: F(null) },
    terms: {
      warrantyPanelProductYears: F(12), warrantyPanelPerformanceYears: F(30), warrantyPanelPerformancePct: F(87.4), warrantyInverterYears: F(10), warrantyBatteryYears: F(10),
      warrantyBatteryCyclesOrPct: F(null), workmanshipYears: F(2), validityDays: F(30), deliveryWeeks: F(6),
      payment: [50, 40, 10].map((pct) => ({ pct, when: "", source: { kind: "proposal", page: 1, label: "", quote: `${pct}%`, check: "verified" } })),
    },
    scope: scope("included"),
  };
}
export const goodOffer = (mutate) => { const r = rawGoodOffer(); if (mutate) mutate(r); return normalizeOffer(r); };

/** An invented roof in Chisinau: 1,290 kWh/kWp, with a monthly shape (12 weights summing to 12). */
export const SUN = { yieldPerKwp: 1290, monthlyShape: [0.45, 0.65, 1.0, 1.25, 1.45, 1.5, 1.55, 1.4, 1.1, 0.75, 0.5, 0.4].map((x, _, a) => (x * 12) / a.reduce((p, q) => p + q, 0)), angle: 35, aspect: 0, orientationGiven: true, place: "Chisinau", precision: "house", api: "5.2", losses: { system: 14 }, variability: null };
export const FLAT_SUN = { ...SUN, monthlyShape: Array(12).fill(1) };

export const SITE = { market: "MD", operator: "premier", profile: null, address: "Strada Exemplu 1, Chisinau" };
export const USE = { kwhYear: 7000, billMonth: null, monthly: null, retailPerKwh: null };

/** A context for one check module, as lib/assessOffer.js builds it. */
export function ctxOf(offer, over = {}) {
  const site = { ...SITE, ...(over.site || {}) };
  return {
    offer, sys: systemOf(offer), site, sun: "sun" in over ? over.sun : SUN, use: { ...USE, basis: "typed", grade: "user_entered", ...(over.use || {}) },
    tech: over.tech || null, climate: over.climate || null, clipping: over.clipping || null, assumptions: over.assumptions || {}, today: "2026-11-05",
    register: "register" in over ? over.register : registerFor({ market: site.market, operator: site.operator, date: "2026-11-05" }),
  };
}

/** A register with the same shape as the real one but round numbers, so a test can work the money by hand: retail 3.75 day and 2.94 night, a flat 2.5 buy-back. */
export const FLAT_REGISTER = {
  market: "MD", operator: "premier", ruleId: "test", version: 1, effectiveFrom: "2024-01-01", currency: "MDL", verified: false,
  retail: { dayPerKwh: 3.75, nightPerKwh: 2.94, flatPerKwh: null, vat: "unrecorded", verification: "unverified" },
  export: { monthlyPerKwh: Array(12).fill(2.5), verification: "unverified" }, mechanism: { code: "net_billing_assumed", verification: "unverified" },
  sources: [{ name: "test table", url: "", date: "2024-01-01", verification: "unverified" }],
};
