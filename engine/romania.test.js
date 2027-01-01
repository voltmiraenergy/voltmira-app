// Romania's prosumer rules as the engine applies them from 2027-01-01 (RO_RULE 2): Law 160/2026 (Monitorul Oficial 603 of 2026-07-23), which
// amends art. 73^1 of Law 123/2012, and ANRE Order 67/2026 (Monitorul Oficial 946 of 2026-11-13). Every expected figure is worked out here by
// hand from the same inputs, not copied from the engine. docs/engineering/romania-2027.md walks through the same home with its monthly table.
import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate, quote, romanianExport, creditsAtRetail, defaultEngineSettings, legacyEngineSettings, MARKETS, FX, RO_RETAIL_RON } from "./engine.js";

const FXR = 5.35;
const E = { ...defaultEngineSettings(), fx: { RON: FXR } };
const near = (a, b, tol, what = "") => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b}`);
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], SEASON = [0.30, 0.40, 0.60, 0.80, 1.00, 1.10, 1.10, 1.00, 0.80, 0.60, 0.40, 0.25];
// 6 kWp at 1,250 kWh/kWp, 5,000 kWh a year, a bill price of 1.26 lei with VAT, running from January 2027
const HOME = { market: "RO", kw: 6, price: 1.26 / FXR, cons: 5000, batt: false, yieldOverride: 1250, startYear: 2027 };

/** The year's energy by hand: used at home and sent out, kWh. `usable`: what the battery can really give in a day. */
function byHand(battKwh = 0, prodFactor = 1) {
  const sum = SEASON.reduce((a, b) => a + b, 0), eta = Math.sqrt(0.9), usable = battKwh * 0.9;
  let self = 0, out = 0;
  DAYS.forEach((d, m) => {
    const made = (7500 * prodFactor * SEASON[m]) / sum, use = (5000 * d) / 365, direct = Math.min(made, use * 0.35);
    const through = Math.min(usable, ((made - direct) / d) * eta, (use - direct) / d / eta);
    self += direct + through * eta * d; out += made - direct - (through / eta) * d;
  });
  return { self, out };
}

test("the credit is the energy price inside the bill price: no VAT, no network, no taxes, no supply component", () => {
  // 1.26 / 1.21 = 1.04132; less 0.53 and 0.12 = 0.39132 lei, against 0.395 in Hidroelectrica's offer for prosumers of December 2026
  const x = romanianExport(1.26 / FXR, E);
  near(x.credit * FXR, 0.39132, 1e-5);
  near(x.after * FXR, 0.40, 1e-9);
  // a dearer contract credits more: 1.97 lei (Electrica, universal service) holds 0.978 of energy
  near(romanianExport(1.97 / FXR, E).credit * FXR, 1.97 / 1.21 - 0.65, 1e-9);
  // the contract's own price for injected energy wins when it is typed
  near(romanianExport(1.26 / FXR, { ...E, roExportRon: 0.395 }).credit * FXR, 0.395, 1e-9);
  // never below zero, never above the bill price itself
  assert.equal(romanianExport(0.5 / FXR, E).credit, 0);
  near(romanianExport(1.26 / FXR, { ...E, roExportRon: 3 }).credit * FXR, 1.26, 1e-9);
  // without a live rate, the static one; the market's fallback price is the same credit
  near(romanianExport(RO_RETAIL_RON / FX.RON, defaultEngineSettings()).credit, MARKETS.RO.feed, 0.001);
});

test("a home without a battery: the first year by hand", () => {
  const h = byHand(0), r = simulate(HOME, E, "expc");
  near(r.energy.self, h.self, 1e-6); near(r.energy.exported, h.out, 1e-6);
  const lei = h.self * 1.26 + h.out * (1.26 / 1.21 - 0.65), upkeep = 6 * 1050 * 0.005;
  near(r.year1 * FXR, lei - upkeep * FXR, 1e-6);
  near(r.parts.year1.bill * FXR, h.self * 1.26, 1e-6);
  near(r.parts.year1.export * FXR, h.out * 0.3913223, 1e-3);
});

test("a battery turns exports at the energy price into use at the full price", () => {
  const a = simulate(HOME, E, "expc"), b = simulate({ ...HOME, batt: true, battKwh: 5 }, E, "expc");
  const h0 = byHand(0), h5 = byHand(5);
  near(b.energy.self, h5.self, 1e-6); near(b.energy.exported, h5.out, 1e-6);
  const gain = (h5.self - h0.self) * 1.26 - (h0.out - h5.out) * (1.26 / 1.21 - 0.65), upkeep = 5 * 500 * 0.005;
  near((b.year1 - a.year1) * FXR, gain - upkeep * FXR, 1e-6);
  assert.ok(b.year1 > a.year1);
  // under the old rule the same battery only cost money
  const old = { ...E, roRule: 1 };
  assert.ok(simulate({ ...HOME, batt: true, battKwh: 5 }, old, "expc").year1 < simulate(HOME, old, "expc").year1);
});

test("the monthly credit ends with 2030: four years from January 2027, then the market price, flat", () => {
  const r = simulate(HOME, E, "expc");
  const net = (y) => r.rows[y - 1] - (y > 1 ? r.rows[y - 2] : -r.cost);
  for (const y of [1, 4, 5, 25]) {
    const k = Math.pow(0.995, y - 1), g = Math.pow(1.03, y - 1), h = byHand(0, k);
    const out = y <= 4 ? (1.26 / 1.21 - 0.65) * g : 0.40;
    near(net(y) * FXR, h.self * 1.26 * g + h.out * out - 6300 * 0.005 * g * FXR, 1e-6, `year ${y}`);
  }
  // started in July 2027 the fourth year holds half a year of it
  const mid = simulate({ ...HOME, startYear: 2027.5 }, E, "expc"), n4 = mid.rows[3] - mid.rows[2], g = Math.pow(1.03, 3), h = byHand(0, Math.pow(0.995, 3));
  near(n4 * FXR, h.self * 1.26 * g + h.out * (0.5 * (1.26 / 1.21 - 0.65) * g + 0.5 * 0.40) - 6300 * 0.005 * g * FXR, 1e-6);
});

test("above 200 kW there is no monthly compensation: the market price from the first year", () => {
  const big = { ...HOME, kw: 201, cons: 100000 }, small = { ...big, kw: 200 };
  const b = simulate(big, E, "expc"), s = simulate(small, E, "expc");
  near((b.parts.year1.export / b.energy.exported) * FXR, 0.40, 1e-9);
  near((s.parts.year1.export / s.energy.exported) * FXR, 1.26 / 1.21 - 0.65, 1e-9);
});

test("an offer that does not say which rule it was computed with keeps the old one, to the cent", () => {
  assert.equal(creditsAtRetail("RO", legacyEngineSettings()), true);
  assert.equal(creditsAtRetail("RO", undefined), true);
  assert.equal(creditsAtRetail("RO", defaultEngineSettings()), false);
  assert.equal(creditsAtRetail("MD", legacyEngineSettings()), false);
  for (const k of Object.keys(legacyEngineSettings())) assert.ok(!k.startsWith("ro"), k + " is not a setting of the time");
  // engine.test.js holds the old rule's own hand calculation: 1,076.1 euro in the first year
  near(simulate({ kw: 6, price: 0.21, cons: 5000, batt: false, market: "RO" }, legacyEngineSettings(), "expc").year1, 1076.1, 0.05);
});

test("the bands stay in order, and the other markets do not read any of this", () => {
  const q = quote({ ...HOME, batt: true, battKwh: 5 }, E);
  assert.ok(q.p.payback > q.e.payback && q.e.payback > q.o.payback);
  for (const market of ["MD", "UA"]) assert.deepEqual(simulate({ ...HOME, market }, E, "expc"), simulate({ ...HOME, market }, { ...E, roRule: 1, roExportRon: 9, roAfterRon: 9 }, "expc"));
});
