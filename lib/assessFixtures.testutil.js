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

// ---- a fuzz over random offers and answers, shared by the tests that must hold for any input

export const TECH = {
  module: { voc: 49.5, vmp: 41.5, isc: 13.9, imp: 13.25, pmax: 550, tcVocPct: -0.27, tcVmpPct: -0.34, noct: 44, maxSystemV: 1500 },
  inverter: { maxDcV: 600, mpptMinV: 125, mpptMaxV: 550, maxInputA: 16, maxIscA: 20, maxDcKw: 9.6 },
  layout: { modulesPerString: 6, stringsPerMppt: 1, mpptsUsed: 2 }, design: { coldC: -10, hotCellC: 70 },
};
export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** `count` random inputs to assessOffer: values missing, typed, unchecked, unconfirmed or odd, with and without the sun, the supplier, technical values. */
export function* fuzzInputs(seed, count) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const val = (lo, hi) => Math.round((lo + r() * (hi - lo)) * 100) / 100;
  const fuzzField = (f, lo, hi) => {
    const x = r();
    if (x < 0.12) return F(null);
    if (x < 0.30) return U(val(lo, hi));
    if (x < 0.42) return F(val(lo, hi), { check: pick(["quote_only", "unverified"]) });
    if (x < 0.50) return F(val(lo, hi), { confirmed: false });
    if (x < 0.62) return F(val(lo, hi));
    return f;
  };
  for (let n = 0; n < count; n++) {
    const o = rawGoodOffer();
    o.stated.dcKwp = fuzzField(o.stated.dcKwp, 0.5, 30); o.stated.acKw = fuzzField(o.stated.acKw, 1, 30); o.stated.batteryKwhNominal = fuzzField(o.stated.batteryKwhNominal, 2, 40);
    o.stated.batteryKwhUsable = r() < 0.3 ? fuzzField(F(null), 2, 40) : F(null); o.stated.priceTotal = fuzzField(o.stated.priceTotal, 5000, 400000);
    o.claims.annualKwh = fuzzField(o.claims.annualKwh, 1000, 30000); o.claims.annualSavings = fuzzField(o.claims.annualSavings, 1000, 90000); o.claims.paybackYears = fuzzField(o.claims.paybackYears, 0.5, 40);
    if (r() < 0.3) o.claims.selfConsumptionPct = fuzzField(F(null), 5, 100);
    if (r() < 0.3) o.claims.tariffPerKwh = fuzzField(F(null), 1, 9);
    for (const l of o.lines) for (const k of ["quantity", "unitRating", "unitPrice", "lineTotal"]) l[k] = fuzzField(l[k], 1, k === "unitRating" ? 600 : 30000);
    if (r() < 0.2) o.lines = o.lines.filter(() => r() < 0.7);
    if (r() < 0.2 && o.lines[0]) o.lines[0].owned = true;
    if (r() < 0.15) o.currency = pick([F("EUR"), F("RON"), F(null), U("MDL")]);
    if (r() < 0.3) for (const k of Object.keys(o.scope)) o.scope[k] = { status: pick(["included", "excluded", "not_stated"]), source: pick([{}, { kind: "user" }, { kind: "proposal", check: "verified", quote: "x", page: 1 }]) };
    if (r() < 0.3) o.terms.payment = pick([[], [{ pct: 60, source: {} }], [{ pct: 50, source: { kind: "user" } }, { pct: 50, source: {} }]]);
    for (const k of ["warrantyPanelProductYears", "warrantyInverterYears", "warrantyBatteryYears", "validityDays"]) if (r() < 0.25) o.terms[k] = F(null);
    const use = pick([{ kwhYear: val(500, 40000), billMonth: null, monthly: null, retailPerKwh: null }, { kwhYear: null, billMonth: val(100, 9000), monthly: null, retailPerKwh: pick([null, val(1, 8)]) }, { kwhYear: null, billMonth: null, monthly: Array.from({ length: 12 }, () => val(100, 1500)), retailPerKwh: null }, { kwhYear: null, billMonth: null, monthly: null, retailPerKwh: null }]);
    const tech = r() < 0.5 ? null : { module: Object.fromEntries(Object.entries(TECH.module).filter(() => r() < 0.8).map(([k, v]) => [k, r() < 0.1 ? -v : v * (0.5 + r())])), inverter: Object.fromEntries(Object.entries(TECH.inverter).filter(() => r() < 0.8).map(([k, v]) => [k, v * (0.4 + r())])), layout: { modulesPerString: Math.ceil(r() * 24), stringsPerMppt: Math.ceil(r() * 3), mpptsUsed: Math.ceil(r() * 3) }, design: r() < 0.5 ? {} : { coldC: -30 + r() * 30, hotCellC: 40 + r() * 40 } };
    yield {
      offer: o, site: { market: pick(["MD", "MD", "RO"]), operator: pick(["premier", "rednord", null]), profile: pick([null, "away", "mixed", "home"]), address: "x" },
      sun: r() < 0.9 ? { ...SUN, yieldPerKwp: val(900, 1600), orientationGiven: r() < 0.5 } : null, use, tech,
      climate: r() < 0.5 ? { tMinC: -24, tMaxC: 38, period: "2001-2020", db: "NASA POWER (MERRA-2)" } : null,
      clipping: r() < 0.3 ? { ratios: [0.6, 0.8, 1], lostPct: [9, 3, 0] } : null,
    };
  }
}
