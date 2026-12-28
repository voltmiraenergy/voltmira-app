// app/p/[code]/offerFigures.js: the one place the client's offer gets its figures, for the PDF and the web page alike.
// These check what the brief forbids getting wrong: stages that do not add up to the total, VAT on a price that is
// not VAT-registered, financing nobody entered, a warranty or a spec nobody verified, scenarios that are not the
// engine's own.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { offerFigures } from "../app/p/[code]/offerFigures.js";

// a frozen quote in the shape lib/proposalPublic.js returns (euro, the engine's rows per scenario)
const rows = (first, step, n = 25) => Array.from({ length: n }, (_, i) => first + step * i);
const quote = {
  cost: 11000, year1: 1000, prod0: 6600, self: 0.73, yieldPerKwp: 1100, horizon: 25,
  bands: {
    pess: { payback: 12.1, rows: rows(-10050, 900), roi: 90 },
    expc: { payback: 10.0, rows: rows(-10000, 1000), roi: 120 },
    opti: { payback: 8.9, rows: rows(-9900, 1100), roi: 150 },
  },
  parts: { year1: { bill: 850, export: 200, opex: 50 }, total: { bill: 30000, export: 5000, opex: 1500 } },
  assumptions: { baseYield: 1100, opexPct: 0.5, quoteValidityDays: 30,
    bands: { pess: { ym: 0.92, degr: 0.8, infl: 0 }, expc: { ym: 1, degr: 0.5, infl: 3 }, opti: { ym: 1.08, degr: 0.3, infl: 5 } } },
};
const base = { code: "abcd1234", company: { name: "SolarTech", currency: "MDL", installWarrantyYears: 5 }, quote, lang: "ro",
  fx: { MDL: 20.33 }, inputs: { kw: 6, batt: true, battKwh: 10, consumption: 4800, price: 3.62, market: "MD", loan: 0 },
  sentAt: "2026-11-23T10:00:00Z", now: Date.parse("2026-12-05T10:00:00Z") };

test("the payment stages add up to the total exactly, in whole lei", () => {
  for (const [cost, steps] of [[11000, [50, 40, 10]], [12345.67, [30, 70]], [9999.99, [33, 33, 34]], [41587, [40, 30, 20, 10]]]) {
    const F = offerFigures({ ...base, quote: { ...quote, cost }, paySchedule: { steps: steps.map((pct, i) => ({ trigger: ["signed", "install", "connect", "handover"][i], pct })) } });
    const local = F.stageAmts.map((e) => Math.round(F.fmt.toLocal(e) * 100));
    const total = Math.round(F.fmt.toLocal(cost)) * 100;
    assert.equal(local.reduce((a, b) => a + b, 0), total, `stages for ${cost} with ${steps}`);
    assert.ok(local.every((m) => m % 100 === 0), "whole lei");
  }
});

test("VAT comes out of a VAT-inclusive price, and a 0 rate shows none", () => {
  assert.equal(offerFigures({ ...base, vatRatePct: 0 }).vatEur, 0);
  const F = offerFigures({ ...base, quote: { ...quote, cost: 12000 }, vatRatePct: 20 });
  assert.equal(F.vatRate, 20);
  assert.ok(Math.abs(F.vatEur - 2000) < 1e-9, String(F.vatEur));
  assert.equal(offerFigures({ ...base, vatRatePct: -5 }).vatEur, 0, "a negative rate is no rate");
});

test("financing exists only when the installer entered an instalment", () => {
  assert.equal(offerFigures(base).loan, 0);
  const F = offerFigures({ ...base, inputs: { ...base.inputs, loan: 120 } });
  assert.equal(F.loan, 120);
  assert.ok(Math.abs(F.loanNet - (1000 / 12 - 120)) < 1e-9);
  // the engine's placeholder rate never becomes a figure here
  assert.ok(!("monthlyPayment" in F) && !("financeRate" in F));
});

test("the three scenarios are the engine's own rows and parameters", () => {
  const F = offerFigures(base);
  assert.deepEqual(F.SC.map((s) => s.k), ["pess", "expc", "opti"]);
  for (const s of F.SC) {
    const r = quote.bands[s.k].rows;
    assert.equal(s.save1, r[0] + quote.cost, "first-year savings = first row + the investment");
    assert.equal(s.net, r[r.length - 1]);
    assert.equal(s.payback, quote.bands[s.k].payback);
  }
  assert.deepEqual(F.SC.map((s) => s.yld), ["−8%", "referință", "+8%"]);
  assert.equal(F.lifeNet, quote.bands.expc.rows[24]);
});

test("the inverter power is every inverter's: two models add up, and one without data leaves it to be confirmed", () => {
  const inv = (brand, model, qty = 1) => ({ kind: "inverter", brand, model, spec: "", qty });
  const of = (...bom) => offerFigures({ ...base, inputs: { ...base.inputs, kw: 24.36 }, bom });
  const F = of(inv("Deye", "SUN-12K-SG04LP3-EU"), inv("Deye", "SUN-10K-SG04LP3-EU"));
  assert.equal(F.acKw, 22);
  assert.ok(Math.abs(F.ratio - 24.36 / 22) < 1e-9);
  assert.equal(of(inv("Deye", "SUN-10K-SG04LP3-EU", 3)).acKw, 30);
  assert.equal(of(inv("Deye", "SUN-12K-SG04LP3-EU"), inv("NoSuchBrand", "X-1")).acKw, null, "never the first one alone");
  assert.equal(of().acKw, null);
  assert.equal(F.wRows.filter((w) => w.what === "Invertor").length, 2, "each model has its own warranty row");
});

test("equipment: the maker's data only for a catalogue model, a warranty only when verified, the rest to be confirmed", () => {
  const F = offerFigures({ ...base, bom: [
    { kind: "panel", brand: "NoSuchBrand", model: "X-1", spec: "460 W", qty: 13 },
    { kind: "inverter", brand: "", model: "", spec: "5 kW hybrid", qty: 1 },
    { kind: "battery", brand: "A", model: "B", qty: 0 },
  ] });
  assert.equal(F.items.length, 2, "a line with no quantity is not shown");
  assert.deepEqual(F.items.map((i) => [i.fromCat, i.warranty]), [[false, null], [false, null]]);
  assert.equal(F.acKw, null, "no catalogue inverter: AC power to be confirmed, never guessed");
  assert.equal(F.ratio, null);
  assert.equal(F.panelQty, 13);
  assert.equal(F.wRows[F.wRows.length - 1].by, "installer");
});

test("a catalogue inverter the datasheet register lacks: AC power from the maker's catalogue; mounting per kWp shown as one set for the panels", () => {
  const F = offerFigures({ ...base, inputs: { ...base.inputs, kw: 6.6 }, bom: [
    { kind: "panel", brand: "Phono Solar", model: "PS460L8-16/QMH", spec: "460 W", qty: 14 },
    { kind: "inverter", brand: "Deye", model: "SUN-6K-SG04LP3", spec: "6 kW hybrid", qty: 1 },
    { kind: "mounting", brand: "K2 Systems", model: "SingleRail 48 / Speed Rail", spec: "roof, tile hooks", qty: 6.6 },
  ] });
  assert.equal(F.dc.fromBom.inverter, false, "this model is not in the register");
  assert.equal(F.acKw, 6, "the catalogue's 6 kW, as the equipment list prints it");
  assert.ok(Math.abs(F.ratio - 1.1) < 1e-9);
  const qty = Object.fromEntries(F.items.map((i) => [i.kind, i.qtyText]));
  assert.equal(qty.panel, "× 14");
  assert.equal(qty.inverter, "× 1");
  assert.equal(qty.mounting, "1 set, pentru 14\u00a0panouri", "one set for the whole system, never 6.6 pieces or a power");
  const counted = offerFigures({ ...base, inputs: { ...base.inputs, kw: 6.6 }, bom: [{ kind: "mounting", brand: "K2 Systems", model: "SingleRail 48 / Speed Rail", qty: 14 }] });
  assert.equal(counted.items[0].qtyText, "× 14", "a counted mounting keeps its count");
});

test("energy: self-use, export and import add up to production and consumption", () => {
  const F = offerFigures(base);
  assert.ok(Math.abs(F.selfKwh + F.expKwh - quote.prod0) < 1e-6);
  assert.ok(Math.abs((F.consEff - F.impKwh) - Math.min(F.selfKwh, F.consEff)) < 1e-6);
  assert.ok(Math.abs(F.prodMonthly.reduce((a, b) => a + b, 0) - quote.prod0) < 1e-6);
});

test("the dates: issued when the link was made, valid for the company's window", () => {
  const F = offerFigures(base);
  assert.equal(F.validTs, Date.parse(base.sentAt) + 30 * 864e5);
  assert.match(F.issuedOn, /2026/);
});

test("the web offer and the PDF both read their figures from offerFigures.js", () => {
  const page = fs.readFileSync(new URL("../app/p/[code]/OfferView.jsx", import.meta.url), "utf8");
  const sheet = fs.readFileSync(new URL("../app/p/[code]/PrintSheet.jsx", import.meta.url), "utf8");
  for (const src of [page, sheet]) assert.match(src, /offerFigures\(\{/);
  // the web offer no longer shows the engine's placeholder loan (9% over 10 years) as a monthly price
  assert.ok(!/amortizedMonthlyPayment|FinanceToggle/.test(page));
  // the same four parts, in the same order
  const order = ["pp-hero-h", "pp-buy-h", "pp-money-h", "pp-terms-h", "pp-acc-h"].map((id) => page.indexOf(`id="${id}"`));
  assert.ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), String(order));
});
