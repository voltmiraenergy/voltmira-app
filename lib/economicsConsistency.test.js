// One house, one set of figures: Discover (the free estimate), the quick check and the independent check on /verify all run the same
// calculation (engine/economics.js), so given identical inputs, assumptions, prices and calculation version they return the same money.
// No network: the place is a picked pin and the sun comes from the cache, as in lib/estimateCore.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateSavings } from "./estimateCore.js";
import { assessOffer } from "./assessOffer.js";
import { checkQuote } from "./quoteCheck.js";
import { rawGoodOffer, F } from "./assessFixtures.testutil.js";
import { ECON_VERSION } from "@voltmira/engine/economics";

const SHAPE = [0.3, 0.45, 0.8, 1.1, 1.4, 1.5, 1.55, 1.4, 1.0, 0.65, 0.35, 0.25];
const k = 12 / SHAPE.reduce((a, b) => a + b, 0);
const MONTHLY = SHAPE.map((v) => v * k);
const CACHED = { yieldPerKwp: 1220, monthlyShape: MONTHLY, variability: { sdPct: 4.4, db: "PVGIS-SARAH2", years: "2005-2020" }, losses: { system: 14 } };
const cachedAdmin = { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { value: CACHED, created_at: new Date().toISOString() } }) }) }), upsert: async () => ({}) }) };
const PLACE = { address: "Strada Exemplu 1, Chișinău", lat: 47.01, lon: 28.86, country: "MD", admin: cachedAdmin };
const SUN = { yieldPerKwp: 1220, monthlyShape: MONTHLY, angle: 35, aspect: 0, orientationGiven: false, place: "Strada Exemplu 1", precision: "house", api: "5.2", variability: null, losses: { system: 14 } };

/** The independent check of an offer for this system at this price, on the same sun and the same use. */
function verify({ kwp, price, use, kind = "residential", operator = "premier" }) {
  const offer = rawGoodOffer();
  offer.lines = offer.lines.filter((l) => l.category !== "battery");
  Object.assign(offer.stated, { dcKwp: F(kwp), batteryKwhNominal: F(null), priceTotal: F(price) });
  Object.assign(offer.claims, { annualKwh: F(null), annualSavings: F(null), paybackYears: F(null) });
  const r = assessOffer({ offer, site: { market: "MD", operator, kind, profile: null, address: "x" }, sun: SUN, use, today: "2026-11-05" });
  assert.equal(r.ok, true);
  return { a: r.assessment, by: Object.fromEntries(r.assessment.records.map((x) => [x.id, x])) };
}

test("Discover and Verify give a home the same year, the same payback range and the same version of the calculation", async () => {
  const d = await estimateSavings({ ...PLACE, kwh: 600 });                      // 600 kWh a month: 7,200 a year (the bill it is turned into and back is priced at the register's rate both ways)
  assert.equal(d.annualConsKwh, 7200);
  assert.equal(d.recommendedKw, 6);
  assert.equal(d.cost.local, 124740, "6 kW at 1,050 EUR a kW, in lei");
  const v = verify({ kwp: d.recommendedKw, price: d.cost.local, use: { kwhYear: d.annualConsKwh } });
  const value = v.by["fin.value"].result.scenarios.central, payback = v.by["fin.payback"].result.years;
  assert.equal(d.annualSavings.local, value.total, "the first year's value in the central case");
  assert.deepEqual(d.payback, { pess: payback.worst, expc: payback.central, opti: payback.best }, "the payback range, scenario by scenario");
  assert.equal(d.evidence.model.calc, ECON_VERSION);
  assert.equal(d.evidence.model.calc, v.a.calc.economics, "and the same version of the calculation");
  assert.equal(d.options.find((o) => o.role === "recommended").payback.expc, payback.central);
  // and the shares of the sun put to use at home are the same scenarios
  const flows = v.by["fin.flows"].result.scenarios;
  assert.equal(d.evidence.selfUse.pct, flows.central.selfSharePct);
  assert.deepEqual(d.evidence.selfUse.range, [flows.worst.selfSharePct, flows.best.selfSharePct]);
  assert.equal(d.evidence.selfUse.model, "flows");
});

test("one monthly bill gives one year's use in Discover and in the offer check (2026-12-22: 4,714 and 4,480 kWh from 1,400 MDL before)", async () => {
  const d = await estimateSavings({ ...PLACE, bill: 1400 });
  const v = verify({ kwp: d.recommendedKw, price: d.cost.local, use: { kwhYear: null, billMonth: 1400 } });
  assert.equal(Math.round(v.a.use.kwhYear), d.annualConsKwh);
});

test("the quick check reads the same prices and the same flows: its payback range is theirs", async () => {
  const d = await estimateSavings({ ...PLACE, kwh: 600 });
  const q = checkQuote({ market: "MD", currency: "MDL", kw: d.recommendedKw, sun: SUN, stated: {}, kwhYear: d.annualConsKwh, priceLocal: d.cost.local, claimedKwh: d.prodKwh, claimedSavingsLocal: d.annualSavings.local }).financial;
  assert.deepEqual(q.paybackAtPrice, d.payback);
  // a saving equal to Discover's own first year is, by construction, inside the quick check's range for that production
  assert.equal(q.class, "within", `${q.claimedSavings} against ${JSON.stringify(q.valueRange)}`);
  assert.equal(q.basis.calc, d.evidence.model.calc);
});

test("a different kind of property changes the figures the same way in all three", async () => {
  const d = await estimateSavings({ ...PLACE, kwh: 600, kind: "business" });
  assert.equal(d.evidence.model.property, "business");
  assert.deepEqual(d.evidence.selfUse.useShares, [45, 60, 75]);
  const v = verify({ kwp: d.recommendedKw, price: d.cost.local, use: { kwhYear: d.annualConsKwh }, kind: "business" });
  assert.equal(d.annualSavings.local, v.by["fin.value"].result.scenarios.central.total);
  assert.deepEqual(d.payback, { pess: v.by["fin.payback"].result.years.worst, expc: v.by["fin.payback"].result.years.central, opti: v.by["fin.payback"].result.years.best });
  const home = await estimateSavings({ ...PLACE, kwh: 600 });
  assert.ok(d.annualSavings.local > home.annualSavings.local, "more of the energy is used on site, so the same roof is worth more");
  const q = checkQuote({ market: "MD", currency: "MDL", kw: d.recommendedKw, sun: SUN, stated: {}, kwhYear: d.annualConsKwh, priceLocal: d.cost.local, kind: "business" }).financial;
  assert.deepEqual(q.paybackAtPrice, d.payback);
});

test("twelve measured months are the measured year in all three", async () => {
  const KWH = [520, 470, 410, 330, 280, 250, 260, 255, 290, 360, 440, 510];
  const last = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const p2 = (n) => String(n).padStart(2, "0");
  const periods = KWH.map((x, i) => `2025-${p2(i + 1)}-01:2025-${p2(i + 1)}-${last[i]}:${x}`).join(";");
  const d = await estimateSavings({ ...PLACE, periods });
  assert.equal(d.annualConsKwh, 4375);
  const v = verify({ kwp: d.recommendedKw, price: d.cost.local, use: { kwhYear: null, monthly: KWH } });
  assert.equal(d.annualSavings.local, v.by["fin.value"].result.scenarios.central.total);
  assert.equal(d.payback.expc, v.by["fin.payback"].result.years.central);
  assert.ok(!v.by["fin.flows"].assumptions.some((a) => a.code === "as_flat_use"), "measured months need no flat-use assumption");
});

test("the other markets keep the engine's own estimate, and the evidence block says so", async () => {
  const ro = await estimateSavings({ ...PLACE, country: "RO", kwh: 600 });
  assert.equal(ro.evidence.model.name, "engine");
  assert.equal(ro.evidence.selfUse.model, "propensity");
  const md = await estimateSavings({ ...PLACE, kwh: 600 });
  assert.equal(md.evidence.model.name, "flows");
});

test("figures are shown to the precision the model has: values to the nearest hundred, paybacks to the half year", async () => {
  const d = await estimateSavings({ ...PLACE, kwh: 600 });
  assert.equal(d.annualSavings.local % 100, 0);
  for (const o of d.options) { assert.equal(o.year1.local % 100, 0); for (const y of Object.values(o.payback)) assert.ok(y === null || (y * 2) % 1 === 0, String(y)); }
  for (const y of Object.values(d.payback)) assert.ok(y === null || (y * 2) % 1 === 0, String(y));
});
