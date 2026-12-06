import { test } from "node:test";
import assert from "node:assert/strict";
import { MARKET_CFG } from "./estimateCore.js";
import { MARKETS } from "@voltmira/engine";

test("the free estimate prices a bill at the market's own default tariff, the one its quote starts with", () => {
  for (const cc of ["RO", "MD", "UA"]) assert.equal(MARKET_CFG[cc].price, MARKETS[cc].defaultPrice, cc);
});

test("Ukraine is estimated in hryvnias, not as Romania", () => {
  assert.equal(MARKET_CFG.UA.currency, "UAH");
});

// ---------- confirmed bills in the estimate (no network: the place is a picked pin, the sun comes from the cache)
import { estimateSavings, EstimateError } from "./estimateCore.js";

const SHAPE = [0.3, 0.45, 0.8, 1.1, 1.4, 1.5, 1.55, 1.4, 1.0, 0.65, 0.35, 0.25];
const k = 12 / SHAPE.reduce((a, b) => a + b, 0);
const CACHED = { yieldPerKwp: 1220, monthlyShape: SHAPE.map((v) => v * k), variability: { sdPct: 4.4, db: "PVGIS-SARAH2", years: "2005-2020" }, losses: { system: 14 } };
const cachedAdmin = { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { value: CACHED, created_at: new Date().toISOString() } }) }) }), upsert: async () => ({}) }) };
const unusedAdmin = new Proxy({}, { get() { throw new Error("the database must not be touched"); } });
const PLACE = { address: "Strada Exemplu 1, Chișinău", lat: 47.01, lon: 28.86, country: "MD", admin: cachedAdmin };
const KWH = [520, 470, 410, 330, 280, 250, 260, 255, 290, 360, 440, 510];
const LASTDAY = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const p2 = (n) => String(n).padStart(2, "0");
const yearOfBills = KWH.map((v, i) => `2025-${p2(i + 1)}-01:2025-${p2(i + 1)}-${LASTDAY[i]}:${v}`).join(";");

test("twelve confirmed bills are the measured year: its consumption, month by month, and a confidence that says so", async () => {
  const r = await estimateSavings({ ...PLACE, periods: yearOfBills, bill: 99999 });
  assert.equal(r.annualConsKwh, 4375, "the bills, not the typed bill");
  assert.equal(r.evidence.consumption.basis, "bills_year");
  assert.deepEqual([r.evidence.consumption.bills, r.evidence.consumption.months, r.evidence.consumption.coverageDays], [12, 12, 365]);
  assert.deepEqual(r.confidence.basis, ["bills_year", "profile_measured"]);
  assert.equal(r.confidence.billMonths, 12);
  assert.ok(r.annualSavings.local > 0 && r.options.length === 3);
});

test("one confirmed bill is one month and an estimate of the year, and the confidence says so", async () => {
  const r = await estimateSavings({ ...PLACE, periods: "2026-07-01:2026-07-31:310" });
  assert.equal(r.annualConsKwh, Math.round((310 / 31) * 365));
  assert.equal(r.evidence.consumption.basis, "bills_estimated");
  assert.deepEqual(r.confidence.basis, ["bills_one", "profile_estimated"]);
  assert.ok(["insufficient", "low", "moderate"].includes(r.confidence.level));
});

test("bills that overlap, or make no sense, are refused before anything else happens", async () => {
  for (const [periods, code] of [
    ["2026-01-01:2026-01-31:400;2026-01-20:2026-02-28:300", "periods_overlap"],
    ["2026-01-01:2026-01-31:abc", "periods_invalid"],
    ["2026-01-01:2026-01-05:40", "period_length"],
    ["2026-01-01:2026-01-31:0", "period_kwh"],
  ]) {
    await assert.rejects(estimateSavings({ ...PLACE, admin: unusedAdmin, periods }), (e) => e instanceof EstimateError && e.code === code && e.status === 400, code);
  }
});

test("a typed monthly bill is one month of bills and an estimated profile", async () => {
  const r = await estimateSavings({ ...PLACE, bill: 1400 });
  assert.deepEqual(r.confidence.basis, ["bills_one", "profile_estimated"]);
  assert.equal(r.evidence.consumption.basis, "bill");
  const none = await estimateSavings({ ...PLACE });
  assert.deepEqual(none.confidence.basis, ["bills_none", "profile_estimated"]);
});

test("the share of the solar energy the estimate puts to use at home is on the record, as an illustrative assumption with the range the scenarios give", async () => {
  const r = await estimateSavings({ ...PLACE, bill: 1400 });
  assert.equal(r.evidence.selfUse.kind, "assumption");
  assert.equal(r.evidence.selfUse.model, "flows", "Moldova runs on the shared financial model");
  assert.deepEqual(r.evidence.selfUse.useShares, [25, 35, 50], "a home: the share of its use that falls under the sun, cautious, central, generous");
  const [lo, hi] = r.evidence.selfUse.range;
  assert.ok(lo <= r.evidence.selfUse.pct && r.evidence.selfUse.pct <= hi, `${lo} <= ${r.evidence.selfUse.pct} <= ${hi}`);
  assert.ok(Number.isInteger(r.evidence.selfUse.pct) && r.evidence.selfUse.pct >= 5 && r.evidence.selfUse.pct <= 95);
  // a home that uses far more than the roof makes can put nearly all of it to use; a small use leaves a surplus
  const heavy = await estimateSavings({ ...PLACE, bill: 14000 });
  const light = await estimateSavings({ ...PLACE, bill: 300 });
  assert.ok(heavy.evidence.selfUse.pct >= light.evidence.selfUse.pct);
  // the other markets keep the engine's own estimate and its one propensity, and the record says which ran
  const ro = await estimateSavings({ ...PLACE, country: "RO", bill: 1400 });
  assert.equal(ro.evidence.selfUse.model, "propensity");
  assert.ok(Math.abs(ro.evidence.selfUse.pct - 55) <= 10);
});

test("a use larger than a home is said to be larger, not silently cut to fit", async () => {
  const big = Array.from({ length: 12 }, (_, i) => `2025-${p2(i + 1)}-01:2025-${p2(i + 1)}-${LASTDAY[i]}:${9000}`).join(";");
  const r = await estimateSavings({ ...PLACE, periods: big });
  assert.equal(r.annualConsKwh, 108000);
  assert.equal(r.recommendedKw, 15);
  assert.equal(r.evidence.sizing.capped, true);
  assert.ok(r.evidence.sizing.uncappedKw > 50);
  const home = await estimateSavings({ ...PLACE, bill: 1400 });
  assert.equal(home.evidence.sizing.capped, false);
});
