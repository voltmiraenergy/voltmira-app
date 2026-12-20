import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessFinancial } from "./assessFinancial.js";
import { normalizeOffer } from "./offerModel.js";
import { goodOffer, ctxOf, F, FLAT_SUN, FLAT_REGISTER, SUN, fuzzInputs } from "./assessFixtures.testutil.js";

// A plain case to work by hand: 6.6 kWp over flat months (709.5 kWh each, 8,514 a year), 600 kWh used every month (7,200 a year),
// retail 3.75, a flat buy-back of 2.5, no battery, and a price of 10,000. Values are shown to the nearest 100, paybacks to the half year.
const noBattery = (price = 10000) => (o) => { o.lines.splice(2, 1); o.stated.batteryKwhNominal = F(null); o.stated.priceTotal = F(price); o.claims.annualKwh = F(null); o.claims.annualSavings = F(null); o.claims.paybackYears = F(null); };
const over = (extra = {}) => ({ sun: FLAT_SUN, register: FLAT_REGISTER, use: { kwhYear: null, monthly: Array(12).fill(600) }, ...extra });
const run = (mutate, o = over()) => assessFinancial(ctxOf(goodOffer(mutate), o));
const by = (recs) => Object.fromEntries(recs.map((r) => [r.id, r]));
/** The same register with every part of it verified: the only way for a finding about money to be a red verdict. */
const VERIFIED = { ...FLAT_REGISTER, verified: true, retail: { ...FLAT_REGISTER.retail, verification: "verified" }, export: { ...FLAT_REGISTER.export, verification: "verified" }, mechanism: { code: "net_billing_assumed", verification: "verified" }, sources: [{ ...FLAT_REGISTER.sources[0], verification: "verified" }] };
const hrs = (f) => Array.from({ length: 8760 }, (_, h) => f(h % 24));
/** A claim of this saving for the production of the plain case (8,514 kWh). */
const claim = (saving, o = over(), kwh = 8514) => by(run((x) => { noBattery()(x); x.claims.annualKwh = F(kwh); x.claims.annualSavings = F(saving); }, o));

test("the flows, worked by hand: direct use is 35 % of a home's use, the rest of the sun is exported", () => {
  const r = run(noBattery());
  assert.deepEqual(validateRecords(r), []);
  const f = by(r)["fin.flows"];
  assert.equal(f.status, "estimated");
  assert.equal(f.code, "flows_ok");
  const c = f.result.scenarios.central;
  assert.deepEqual([c.productionKwh, c.directKwh, c.exportKwh, c.importKwh, c.batteryKwh, c.useKwh], [8514, 2520, 5994, 4680, 0, 7200], "S = 12 x min(709.5, 600 x 0.35)");
  assert.deepEqual([f.result.scenarios.worst.directKwh, f.result.scenarios.best.directKwh], [1800, 3600], "25 % and 50 % of the use");
  assert.equal(f.result.scenarios.worst.productionKwh, 7833, "the pessimistic band, 0.92 of PVGIS");
  assert.equal(c.physicalSharePct, 85, "the ceiling is min(P, C): 7,200 of 8,514");
  assert.equal(c.selfSharePct, 30, "2,520 of 8,514");
  assert.deepEqual(f.result.directShares, { worst: 0.25, central: 0.35, best: 0.5 });
  assert.equal(f.result.kind, "residential");
  // the direct-use shares are visible, named assumptions: illustrative, and for this kind of property
  assert.deepEqual(f.inputs.filter((i) => i.name.startsWith("direct share")).map((i) => [i.value, i.grade]), [[0.25, "assumption"], [0.35, "assumption"], [0.5, "assumption"]]);
  assert.ok(f.assumptions.some((a) => a.code === "as_direct_share" && a.params.mid === 0.35 && a.params.kind === "residential"));
  assert.ok(f.limitations.some((l) => l.code === "no_hourly_data"));
  assert.ok(!f.assumptions.some((a) => a.code === "as_flat_use"), "measured months need no flat-use assumption");
  assert.equal(f.result.calc, "2026-11-05.1", "the version of the calculation is on the record");
});

test("the household's own description sets the central case of a home", () => {
  const home = by(run(noBattery(), over({ site: { profile: "home" } })))["fin.flows"].result;
  assert.equal(home.directShares.central, 0.5);
  assert.equal(home.scenarios.central.directKwh, 3600);
  const away = by(run(noBattery(), over({ site: { profile: "away" } })))["fin.flows"].result;
  assert.equal(away.directShares.central, 0.25);
});

// ---- the regression cases: one property for each way the energy and the money can divide

test("1. a home that is empty by day: little is used at home, the surplus is most of the value, and the result says it leans on the unverified rule", () => {
  const r = by(run(noBattery(), over({ site: { profile: "away" } })));
  const c = r["fin.flows"].result.scenarios.central;
  assert.deepEqual([c.directKwh, c.exportKwh], [1800, 6714], "25 % of the 7,200 kWh used at once; the rest of the 8,514 kWh goes to the grid");
  // 1,800 x 3.75 = 6,750 avoided; 6,714 x 2.5 = 16,785 for the surplus
  assert.deepEqual(r["fin.value"].result.scenarios.central, { direct: 6800, battery: 0, export: 16800, total: 23600 });
  assert.ok(r["fin.value"].limitations.some((l) => l.code === "export_dependent" && l.params.pct === 71), "71 % of the value is money for the surplus");
  assert.equal(r["fin.value"].outcome, "attention", "a result that is mostly money for the surplus needs clarification while the rule is unverified");
  assert.deepEqual(r["fin.value"].questions.map((q) => q.code), ["q_fin_surplus"]);
});

test("2. a business that works in daylight: more of the energy is used on site, so the same roof is worth more, and a saving that a home could not reach is inside", () => {
  const biz = by(run(noBattery(), over({ site: { kind: "business" } })));
  const c = biz["fin.flows"].result.scenarios.central;
  assert.deepEqual([c.directKwh, c.exportKwh], [4320, 4194], "60 % of the use falls under the sun: 12 x min(709.5, 600 x 0.6)");
  assert.deepEqual(biz["fin.flows"].result.directShares, { worst: 0.45, central: 0.6, best: 0.75 });
  assert.equal(biz["fin.flows"].result.kind, "business");
  assert.deepEqual(biz["fin.value"].result.scenarios.central, { direct: 16200, battery: 0, export: 10500, total: 26700 }, "4,320 x 3.75 and 4,194 x 2.5");
  assert.ok(biz["fin.flows"].assumptions.some((a) => a.code === "as_direct_share" && a.params.kind === "business" && a.params.high === 0.75));
  assert.ok(biz["fin.value"].result.scenarios.central.total > by(run(noBattery()))["fin.value"].result.scenarios.central.total);
  // a saving of 28,000 on the promised 8,514 kWh: a business's scenarios reach 28,100, a home's stop at 25,800
  assert.deepEqual(claim(28000, over({ site: { kind: "business" } }))["fin.claim"].result.valueRange, [25400, 28100]);
  assert.equal(claim(28000, over({ site: { kind: "business" } }))["fin.claim"].code, "claim_within");
  assert.equal(claim(28000)["fin.claim"].code, "claim_above_scenarios");
  // the same figures are not applied to a farm or a commercial property
  const shares = (kind) => Object.values(by(run(noBattery(), over({ site: { kind } })))["fin.flows"].result.directShares);
  assert.deepEqual(shares("farm"), [0.3, 0.45, 0.6]);
  assert.deepEqual(shares("commercial"), [0.4, 0.55, 0.7]);
});

test("3. a property that exports most of what it makes: the surplus rule matters, and the payback shows how much", () => {
  const r = by(run(noBattery(70000), over({ use: { kwhYear: null, monthly: Array(12).fill(100) } })));
  const c = r["fin.flows"].result.scenarios.central;
  assert.deepEqual([c.directKwh, c.exportKwh, c.selfSharePct], [420, 8094, 5], "100 kWh a month against a roof that makes 709");
  assert.deepEqual(r["fin.value"].result.scenarios.central, { direct: 1600, battery: 0, export: 20200, total: 21800 }, "93 % of the value is the surplus");
  assert.equal(r["fin.value"].outcome, "attention");
  assert.ok(r["fin.payback"].limitations.some((l) => l.code === "export_dependent"));
  assert.equal(r["fin.payback"].outcome, "attention");
  const s = r["fin.payback"].result.exportSensitivity;
  assert.ok(s.half - s.register >= 1.5, `paying half for the surplus moves the payback by years, not months: ${s.register} -> ${s.half}`);
  assert.ok(s.atRetail < s.register, "crediting it at the retail price shortens it");
  // with the rules verified the dependence is no longer an open question
  const verified = by(run(noBattery(70000), over({ register: VERIFIED, use: { kwhYear: null, monthly: Array(12).fill(100) } })));
  assert.equal(verified["fin.value"].outcome, "ok");
  assert.ok(!verified["fin.value"].limitations.some((l) => l.code === "export_dependent"));
});

test("4. a property whose use is measured hour by hour: direct use is read, not assumed, and the scenarios stop guessing it", () => {
  // a workshop that uses 1.2 kWh in each of the hours 8 to 15 (3,504 kWh a year), under a sun that gives its year in those hours
  const sun = { ...FLAT_SUN, pvHourlyPerKwp: hrs((hr) => (hr >= 8 && hr < 16 ? 1 : 0)) };
  const hourly = hrs((hr) => (hr >= 8 && hr < 16 ? 1.2 : 0));
  const r = by(run(noBattery(), over({ sun, use: { kwhYear: null, monthly: null, hourly }, site: { kind: "business" } })));
  assert.deepEqual(validateRecords(Object.values(r)), []);
  const f = r["fin.flows"];
  assert.equal(f.code, "flows_measured");
  assert.deepEqual([f.result.scenarios.central.directKwh, f.result.scenarios.central.exportKwh, f.result.scenarios.central.useKwh], [3504, 5010, 3504], "all of its use falls under the sun");
  assert.deepEqual(f.result.directShares, { worst: null, central: null, best: null });
  assert.equal(f.result.measured, true);
  assert.ok(f.assumptions.some((a) => a.code === "as_hourly_measured") && !f.assumptions.some((a) => a.code === "as_direct_share"));
  assert.ok(!f.inputs.some((i) => i.name.startsWith("direct share")), "no assumed share among the inputs");
  assert.ok(!f.limitations.some((l) => l.code === "no_hourly_data"));
  // 3,504 x 3.75 = 13,140 avoided; the surplus 5,010 x 2.5 = 12,525 in the central case
  assert.deepEqual(r["fin.value"].result.scenarios.central, { direct: 13100, battery: 0, export: 12500, total: 25600 });
  // the promised production is valued the same way in every scenario: the range collapses to the one the measurement gives
  const c1 = claim(30000, over({ sun, use: { kwhYear: null, monthly: null, hourly } }))["fin.claim"];
  assert.deepEqual(c1.result.valueRange, [25600, 25600]);
  assert.equal(c1.code, "claim_above_scenarios");
  assert.equal(claim(25600, over({ sun, use: { kwhYear: null, monthly: null, hourly } }))["fin.claim"].code, "claim_within");
  assert.equal(claim(25500, over({ sun, use: { kwhYear: null, monthly: null, hourly } }))["fin.claim"].code, "claim_below_scenarios");
  // a home of the same size that is out all day would not use it: the measurement, not the property's kind, decides
  const away = hrs((hr) => (hr < 7 || hr >= 18 ? 0.3 : 0.04));
  const a = by(run(noBattery(), over({ sun, use: { kwhYear: null, monthly: null, hourly: away } })))["fin.flows"].result.scenarios.central;
  assert.ok(a.directKwh < 0.25 * a.useKwh, `${a.directKwh} of ${a.useKwh} kWh used at once`);
});

test("5. a property known by its yearly figure only: the year is spread by days and the record says so", () => {
  const r = by(run(noBattery(), over({ use: { kwhYear: 7200, monthly: null } })));
  const f = r["fin.flows"];
  assert.equal(f.code, "flows_ok");
  assert.ok(f.assumptions.some((a) => a.code === "as_flat_use"), "a flat use through the year is an assumption");
  assert.equal(f.result.scenarios.central.directKwh, 2520, "35 % of 7,200 whatever the spread, while the sun is bigger than the use");
  assert.equal(f.result.scenarios.central.useKwh, 7200);
  assert.equal(r["fin.value"].status, "estimated");
  const withBill = by(run(noBattery(), over({ use: { kwhYear: 7200, monthly: null, basis: "bill" } })))["fin.flows"];
  assert.ok(withBill.assumptions.some((a) => a.code === "as_use_from_bill"));
});

test("6. an offer whose money cannot be placed (no supplier, no surplus prices, another market): incomplete, saying what is missing, never a verdict", () => {
  const noOperator = claim(30000, over({ register: null, site: { operator: null } }));
  assert.equal(noOperator["fin.register"].code, "reg_operator_unknown");
  for (const id of ["fin.value", "fin.payback", "fin.claim"]) {
    assert.equal(noOperator[id].status, "incomplete", id);
    assert.ok(noOperator[id].missing.some((m) => m.item === "operator"), id);
    assert.notEqual(noOperator[id].outcome, "problem", id);
  }
  assert.equal(noOperator["fin.flows"].status, "estimated", "the energy comes first and needs no prices");
  assert.equal(noOperator["fin.ceiling"], undefined);
  // a register without the operator's surplus prices
  const noExport = { ...FLAT_REGISTER, export: { monthlyPerKwh: Array(12).fill(null), verification: "unverified" } };
  const r = claim(30000, over({ register: noExport }));
  for (const id of ["fin.value", "fin.claim"]) { assert.equal(r[id].status, "incomplete", id); assert.ok(r[id].missing.some((m) => m.item === "prices"), id); }
  const ro = claim(30000, over({ register: null, site: { market: "RO", operator: null } }));
  assert.equal(ro["fin.register"].code, "reg_market_unsupported");
  assert.ok(ro["fin.claim"].missing.some((m) => m.item === "market_rules"));
  for (const recs of [noOperator, r, ro]) {
    assert.deepEqual(validateRecords(Object.values(recs)), []);
    assert.ok(Object.values(recs).every((x) => x.outcome !== "problem"), "no red from money that could not be placed");
  }
});

test("7. unrealistic claimed savings: above the scenarios is a clarification; above what the whole production could be worth is a clarification until the prices are verified, and a contradiction after", () => {
  // 8,514 kWh at the highest retail price in play (3.75 plus 20 % VAT for a home = 4.50) is at most 38,313
  const c = claim(50000);
  assert.deepEqual([c["fin.claim"].code, c["fin.claim"].outcome], ["claim_above_scenarios", "attention"]);
  assert.deepEqual([c["fin.ceiling"].code, c["fin.ceiling"].outcome], ["ceiling_exceeded", "attention"], "unverified prices cannot support a red verdict");
  assert.deepEqual([c["fin.ceiling"].result.ceilingPerKwh, c["fin.ceiling"].result.ceilingValue, c["fin.ceiling"].result.perKwhProduced, c["fin.ceiling"].result.rulesVerified], [4.5, 38300, 5.87, false]);
  assert.ok(c["fin.ceiling"].limitations.some((l) => l.code === "mechanism_unverified") && c["fin.ceiling"].limitations.some((l) => l.code === "vat_unrecorded"));
  assert.deepEqual(c["fin.ceiling"].questions.map((q) => q.code), ["q_fin_basis"]);
  // with the rules verified the same claim is a demonstrated contradiction: no tariff pays more than retail for a kWh
  const v = claim(50000, over({ register: VERIFIED }));
  assert.deepEqual([v["fin.ceiling"].code, v["fin.ceiling"].outcome], ["ceiling_exceeded", "problem"]);
  assert.ok(!v["fin.ceiling"].limitations.some((l) => l.code === "mechanism_unverified"));
  assert.deepEqual(v["fin.claim"].outcome, "attention", "the comparison with the scenarios stays a request, the contradiction is the ceiling's alone");
  assert.deepEqual(validateRecords(Object.values(v)), [], "and the red record rests on nothing assumed or unverified");
  // the boundary: at the ceiling it is not over it; a hundred above it is
  assert.equal(claim(38300, over({ register: VERIFIED }))["fin.ceiling"], undefined);
  assert.equal(claim(38400, over({ register: VERIFIED }))["fin.ceiling"].outcome, "problem");
  // a person's own price per kWh is the ceiling when they gave one
  const own = claim(30000, over({ use: { kwhYear: null, monthly: Array(12).fill(600), retailPerKwh: 3.0 } }));
  assert.equal(own["fin.ceiling"].result.ceilingPerKwh, 3, "8,514 x 3.00 = 25,542 is the most their kWh can be worth");
  assert.equal(own["fin.ceiling"].outcome, "attention");
  assert.equal(claim(25500, over({ use: { kwhYear: null, monthly: Array(12).fill(600), retailPerKwh: 3.0 } }))["fin.ceiling"], undefined);
});

test("8. no verdict about money is red unless the rules are verified: over many invented offers, and with the register verified, only the ceiling can be", () => {
  let cases = 0, reds = 0;
  for (const i of fuzzInputs(20261105, 250)) {
    const offer = normalizeOffer(i.offer);
    for (const register of [FLAT_REGISTER, VERIFIED]) {
      const recs = assessFinancial(ctxOf(offer, { sun: i.sun, use: i.use, site: { ...i.site, kind: ["residential", "business", "farm", "commercial"][cases % 4] }, register: i.site.market === "MD" ? register : null }));
      cases++;
      assert.deepEqual(validateRecords(recs), [], "case " + cases);
      for (const r of recs.filter((x) => x.dimension === "financial" || x.dimension === "register")) {
        if (r.outcome !== "problem") continue;
        reds++;
        assert.equal(register, VERIFIED, `${r.id} is red on unverified rules`);
        assert.equal(r.id, "fin.ceiling", `${r.id} is red but only the ceiling may be`);
        assert.ok(r.result.claimedSavings > r.result.ceilingValue, "and only when the claim is over the ceiling");
      }
    }
  }
  assert.ok(cases >= 500);
  assert.ok(reds > 0, "the verified register did produce some reds, so the test is able to see them");
});

// ---- the numbers

test("the value of a year, worked by hand, for the three scenarios, each part on its own", () => {
  const v = by(run(noBattery()))["fin.value"];
  assert.equal(v.status, "estimated");
  // central: 2,520 x 3.75 = 9,450 and 5,994 x 2.5 = 14,985, to the nearest 100 and added up from the rounded parts
  assert.deepEqual(v.result.scenarios.central, { direct: 9500, battery: 0, export: 15000, total: 24500 });
  // worst: 1,800 x 3.75 = 6,750 and 6,032.88 x 2.5 = 15,082; best: 3,600 x 3.75 = 13,500 and 5,595.12 x 2.5 = 13,988
  assert.deepEqual(v.result.scenarios.worst, { direct: 6800, battery: 0, export: 15100, total: 21900 });
  assert.deepEqual(v.result.scenarios.best, { direct: 13500, battery: 0, export: 14000, total: 27500 });
  assert.deepEqual(v.result.range, [21900, 27500]);
  assert.equal(v.result.unit, "MDL/year");
  assert.ok(v.inputs.some((i) => i.name.startsWith("retail price avoided") && i.grade === "public_data"));
  assert.ok(v.assumptions.some((a) => a.code === "as_mechanism_net_billing"));
  assert.ok(v.limitations.some((l) => l.code === "mechanism_unverified"));
  assert.ok(v.limitations.some((l) => l.code === "conditions_unverified"), "the contract conditions that can change it are named as unverified");
  assert.ok(v.limitations.some((l) => l.code === "vat_unrecorded"));
  assert.equal(v.sources[0].name, "test table");
});

test("a price the person pays per kWh replaces the register's retail rate, and is theirs", () => {
  const own = by(run(noBattery(), over({ use: { kwhYear: null, monthly: Array(12).fill(600), retailPerKwh: 3.5 } })))["fin.value"];
  assert.equal(own.result.scenarios.central.direct, 8800, "2,520 x 3.5 = 8,820");
  assert.ok(own.inputs.some((i) => i.name === "your price per kWh" && i.grade === "user_entered"));
  assert.ok(!own.limitations.some((l) => l.code === "vat_unrecorded"), "their price is theirs, VAT and all");
});

test("the payback is a range to the half year across scenarios, its parts apart, and it says what moves it", () => {
  const p = by(run(noBattery(10000)))["fin.payback"];
  assert.equal(p.status, "estimated");
  assert.deepEqual(p.result.years, { worst: 0.5, central: 0.5, best: 0.5 }, "10,000 against 24,000 a year: about five months, shown to the half year");
  assert.equal(p.result.horizon, 25);
  assert.deepEqual(p.result.beyondHorizon, { worst: false, central: false, best: false });
  // the first year in the central case: what is avoided, what the surplus earns, what the upkeep takes (0.5 % of the price)
  assert.deepEqual(p.result.firstYear, { avoidedPurchases: 9500, surplusMoney: 15000, upkeep: 50, net: 24450 });
  assert.deepEqual(Object.keys(p.result.exportSensitivity), ["register", "half", "atRetail"]);
  assert.ok(p.assumptions.some((a) => a.code === "as_upkeep" && a.params.pct === 0.5));
  assert.ok(p.assumptions.some((a) => a.code === "as_no_subsidy"));
  assert.ok(p.limitations.some((l) => l.code === "mechanism_unverified"), "under the rule VoltMira currently assumes (unverified)");
  // a realistic price spreads the range, in the order worst, central, best
  const real = by(run(noBattery(120000)))["fin.payback"].result;
  assert.deepEqual(real.years, { worst: 6, central: 5, best: 4.5 });
  assert.ok(real.exportSensitivity.half > real.exportSensitivity.register && real.exportSensitivity.atRetail < real.exportSensitivity.register, "a lower surplus price lengthens it, retail shortens it");
  assert.ok(real.noUpkeep <= real.exportSensitivity.register, "without upkeep it is never longer");
  assert.equal(real.batteryReplacement, null, "no battery, nothing to replace");
});

test("a battery replaced on the way is a sensitivity from the offer's own warranty and price, never in the base payback", () => {
  const withBattery = (warranty) => by(run((o) => { o.claims.annualKwh = F(null); o.claims.annualSavings = F(null); o.claims.paybackYears = F(null); o.terms.warrantyBatteryYears = F(warranty); }))["fin.payback"].result;
  const early = withBattery(2);
  // the battery's 21,500 line is before VAT and the offer's total after: on the total's basis it is 21,500 x 1.2 (since 2026-12-13)
  assert.deepEqual(early.batteryReplacement && [early.batteryReplacement.year, early.batteryReplacement.cost], [2, 25800], "both numbers are the document's, on the total's basis");
  assert.ok(early.batteryReplacement.payback > early.exportSensitivity.register, "replaced before it has paid back, it takes longer");
  const late = withBattery(10);
  assert.ok(late.batteryReplacement.payback === late.exportSensitivity.register, "replaced after it has paid back, it changes nothing about when it did");
  assert.equal(early.years.central, late.years.central, "the base payback leaves the replacement out");
  assert.equal(by(run((o) => { o.claims.annualKwh = F(null); o.claims.annualSavings = F(null); o.claims.paybackYears = F(null); o.terms.warrantyBatteryYears = F(null); }))["fin.payback"].result.batteryReplacement, null, "no warranty, no assumed life");
});

test("a payback that is not reached within 25 years is null, not a number", () => {
  const p = by(run(noBattery(900000)))["fin.payback"].result;
  assert.deepEqual(p.years, { worst: null, central: null, best: null });
  assert.deepEqual(p.beyondHorizon, { worst: true, central: true, best: true });
});

test("the claimed payback is placed against the whole range, with no margin of its own and never a red verdict", () => {
  // (with the rules verified, so that what a claim does to the outcome is not mixed with the open question about the surplus)
  const withClaim = (years, price = 120000) => by(run((o) => { noBattery(price)(o); o.claims.paybackYears = F(years); }, over({ register: VERIFIED })))["fin.payback"];
  // this price gives 4.5 (best), 5 (central) and 6 (worst) years
  const at = (y) => withClaim(y);
  assert.deepEqual([at(1).code, at(1).outcome], ["payback_faster", "attention"], "even a claim far faster than our best case is a request, not a red verdict");
  assert.deepEqual([at(4.2).code, at(4.2).outcome], ["payback_faster", "attention"]);
  assert.equal(at(4.5).code, "payback_in_range", "the best case itself is inside");
  assert.equal(at(5.5).code, "payback_in_range");
  assert.equal(at(6).code, "payback_in_range", "so is the worst");
  assert.deepEqual([at(6.5).code, at(6.5).outcome], ["payback_slower", "ok"], "a more cautious claim is not a problem");
  assert.equal(at(4.3).code, "payback_in_range", "compared at the half year it is shown to: 4.3 and 4.5 are the same");
  assert.equal(withClaim(null).code, "payback_range");
  // a home's central case puts most of the value in the surplus, so while the rules are unverified even a cautious claim carries the request
  const unverified = by(run((o) => { noBattery(120000)(o); o.claims.paybackYears = F(7); }))["fin.payback"];
  assert.deepEqual([unverified.code, unverified.outcome], ["payback_slower", "attention"]);
  assert.deepEqual(at(3).questions.map((q) => q.code), ["q_payback_basis"]);
  // with no payback stated, one is made from the price and the claimed saving
  const derived = by(run((o) => { noBattery(120000)(o); o.claims.annualSavings = F(24000); }))["fin.payback"];
  assert.equal(derived.result.claimedYears, 5, "120,000 / 24,000");
});

test("a promised saving is placed against the value of the promised production, in whole hundreds, and never turned into a share of energy", () => {
  // for 8,514 kWh a home's scenarios are worth 23,600 (25 % of the use under the sun) to 25,800 (50 %)
  const c = claim(25000)["fin.claim"];
  assert.deepEqual([c.code, c.outcome], ["claim_within", "ok"]);
  assert.deepEqual(c.result.valueRange, [23600, 25800]);
  assert.deepEqual([c.result.perKwhProduced, c.result.retailPerKwh, c.result.productionFrom, c.result.kind], [2.94, 3.75, "claim", "residential"]);
  assert.equal(Object.keys(c.result).some((k) => /share|implied|physical/i.test(k)), false, "nothing inferred about self-consumption");
  assert.deepEqual(c.questions, []);
  // the boundaries, at the precision the figures are shown
  for (const [saving, code] of [[23500, "claim_below_scenarios"], [23600, "claim_within"], [25800, "claim_within"], [25900, "claim_above_scenarios"]]) assert.equal(claim(saving)["fin.claim"].code, code, String(saving));
  assert.equal(claim(25849)["fin.claim"].code, "claim_within", "a figure that rounds to the top of the range is inside it");
  // the two examples that were red: 30,000 on 8,300 kWh and 28,000 on 7,500 kWh are requests for clarification, with the reason
  const a = claim(30000, over(), 8300)["fin.claim"];
  assert.deepEqual([a.code, a.outcome], ["claim_above_scenarios", "attention"]);
  assert.deepEqual(a.questions.map((q) => q.code), ["q_fin_basis"]);
  const b = claim(28000, over(), 7500)["fin.claim"];
  assert.deepEqual([b.code, b.outcome], ["claim_above_scenarios", "attention"]);
  assert.equal(by(run(noBattery()))["fin.ceiling"], undefined);
  assert.equal(claim(30000, over(), 8300)["fin.ceiling"], undefined, "3.61 a kWh is below any tariff in play: no contradiction");
  // without a claimed production the PVGIS figure stands in, and the record says so
  assert.equal(by(run((o) => { noBattery()(o); o.claims.annualSavings = F(25000); }))["fin.claim"].result.productionFrom, "pvgis");
});

test("without a supplier, a market the register covers, the use or a price, the money is incomplete and says which", () => {
  const noOperator = by(run(noBattery(), over({ register: null, site: { operator: null } })));
  assert.equal(noOperator["fin.register"].code, "reg_operator_unknown");
  assert.equal(noOperator["fin.flows"].status, "estimated", "flows need no prices: energy comes first");
  for (const id of ["fin.value", "fin.payback"]) { assert.equal(noOperator[id].status, "incomplete", id); assert.ok(noOperator[id].missing.some((m) => m.item === "operator"), id); }
  const ro = by(run(noBattery(), over({ register: null, site: { market: "RO", operator: null } })));
  assert.equal(ro["fin.register"].code, "reg_market_unsupported");
  assert.ok(ro["fin.register"].limitations.some((l) => l.code === "moldova_only"));
  assert.ok(ro["fin.value"].missing.some((m) => m.item === "market_rules"));
  const noUse = by(run(noBattery(), over({ use: { kwhYear: null, monthly: null } })));
  assert.equal(noUse["fin.flows"].status, "incomplete");
  assert.ok(noUse["fin.flows"].missing.some((m) => m.item === "annual_use"));
  assert.equal(noUse["fin.payback"].status, "incomplete");
  const noSun = by(run(noBattery(), over({ sun: null })));
  assert.ok(noSun["fin.flows"].missing.some((m) => m.item === "site_address"));
  const noPrice = by(run((o) => { noBattery()(o); o.stated.priceTotal = F(null); for (const l of o.lines) { l.unitPrice = F(null); l.lineTotal = F(null); } }));
  assert.equal(noPrice["fin.payback"].status, "incomplete");
  assert.ok(noPrice["fin.payback"].missing.some((m) => m.item === "price"));
  assert.equal(noPrice["fin.value"].status, "estimated", "the value of the sun does not need the price");
  const noCurrency = by(run((o) => { noBattery()(o); o.currency = F(null); }));
  assert.equal(noCurrency["fin.value"].status, "incomplete");
  assert.ok(noCurrency["fin.value"].missing.some((m) => m.item === "currency"));
  for (const recs of [noOperator, ro, noUse, noSun, noPrice, noCurrency]) assert.deepEqual(validateRecords(Object.values(recs)), []);
});

test("an offer in euros is valued in euros at the engine's static rate, and says so", () => {
  const eur = by(run((o) => { noBattery(500)(o); o.currency = F("EUR"); }));
  assert.equal(eur["fin.value"].result.unit, "EUR/year");
  assert.ok(eur["fin.value"].assumptions.some((a) => a.code === "as_fx_static" && a.params.currency === "EUR"));
  // 24,435 MDL at 19.8 MDL per EUR is 1,234 EUR, shown to the nearest 10
  assert.ok(Math.abs(eur["fin.value"].result.scenarios.central.total - 24435 / 19.8) <= 20, String(eur["fin.value"].result.scenarios.central.total));
});

test("the proposal's own tariff is flagged only above the highest retail price in play, VAT included; its self-consumption is placed in the scenarios", () => {
  const t = (v) => by(run((o) => { noBattery()(o); o.claims.tariffPerKwh = F(v); }))["fin.stated_tariff"];
  assert.deepEqual([t(3.75).code, t(3.75).outcome], ["tariff_ok", "ok"]);
  assert.deepEqual([t(4.5).code, t(4.5).outcome], ["tariff_ok", "ok"], "3.75 plus 20 % VAT is a tariff the register's rate can explain");
  assert.deepEqual([t(4.51).code, t(4.51).outcome], ["tariff_high", "attention"]);
  assert.deepEqual([t(4.51).result.referencePerKwh, t(4.51).result.ceilingPerKwh], [3.75, 4.5]);
  assert.deepEqual(t(4.51).questions.map((q) => q.code), ["q_fin_tariff"]);
  const biz = by(run((o) => { noBattery()(o); o.claims.tariffPerKwh = F(4.5); }, over({ site: { kind: "business" } })))["fin.stated_tariff"];
  assert.equal(biz.code, "tariff_high", "a business recovers VAT, so the VAT reading is not offered to it");
  // our scenarios put 23 % (cautious), 30 % and 39 % of the production to use at home; the use allows 85 %
  const s = (pct) => by(run((o) => { noBattery()(o); o.claims.selfConsumptionPct = F(pct); }))["fin.stated_selfshare"];
  assert.deepEqual([s(30).code, s(23).code, s(39).code], ["selfshare_within", "selfshare_within", "selfshare_within"]);
  assert.deepEqual([s(40).code, s(40).outcome], ["selfshare_above_scenarios", "attention"]);
  assert.deepEqual([s(85).code, s(86).code, s(86).outcome], ["selfshare_above_scenarios", "selfshare_above_use", "attention"], "above what the use allows is a question about the definition, not a contradiction");
  assert.equal(s(22).code, "selfshare_below_scenarios");
  assert.deepEqual(s(86).result.scenarioPct, [23, 39]);
  assert.equal(by(run(noBattery()))["fin.stated_tariff"], undefined, "nothing stated, nothing compared");
});

test("a battery adds energy and money with its losses reported, and its value depends on the tariff it displaces", () => {
  const b = by(run((o) => { o.claims.annualKwh = F(null); o.claims.annualSavings = F(null); o.claims.paybackYears = F(null); }))["fin.battery"];
  assert.equal(b.status, "estimated");
  assert.equal(b.result.usableKwh, 9.2, "10.24 kWh nominal, 90 % of it usable (an assumption, since the proposal states none)");
  assert.ok(b.assumptions.some((a) => a.code === "as_battery_usable" && a.params.pct === 90));
  assert.ok(b.assumptions.some((a) => a.code === "as_round_trip" && a.params.pct === 90));
  const e = b.result.energy.central;
  assert.ok(e.onSiteExtraKwh > 2500 && e.onSiteExtraKwh < 3300, "about 3,190 kWh a year more used at home: " + e.onSiteExtraKwh);
  assert.ok(e.lossKwh > 300 && e.lossKwh < 420, "and 355 kWh lost to the round trip: " + e.lossKwh);
  assert.equal(b.result.batteryPrice, 25800, "the 21,500 line before VAT, with the offer's 20 % VAT, as the total it is set against");
  assert.equal(b.result.batteryPriceBasis, "with_vat");
  // at the night rate (a two-rate meter) it earns little; at the day rate (a single rate) much more
  assert.ok(b.result.addedValuePerYear.central > 400 && b.result.addedValuePerYear.central < 650, "night basis: " + b.result.addedValuePerYear.central);
  assert.ok(b.result.singleRate.addedValuePerYear.central > 2900 && b.result.singleRate.addedValuePerYear.central < 3300, "single rate: " + b.result.singleRate.addedValuePerYear.central);
  assert.ok(b.result.simplePaybackYears.central > 30, "over thirty years on the night basis");
  assert.ok(b.result.singleRate.simplePaybackYears.central < 10);
  // with a ten-year warranty that is "depends on the tariff", not a verdict
  assert.equal(b.code, "battery_depends_on_tariff");
  assert.equal(b.outcome, "attention");
  assert.deepEqual(b.questions.map((q) => q.code), ["q_battery_usable"], "a stated warranty needs no question about one");
  assert.ok(b.assumptions.some((a) => a.code === "as_battery_night_rate"));
  // the person's own price per kWh is one price for everything
  const own = by(run(null, over({ use: { kwhYear: null, monthly: Array(12).fill(600), retailPerKwh: 3.75 } })))["fin.battery"];
  assert.equal(own.result.singleRate, null);
});

test("a battery with no price in the proposal is asked about; without a warranty the proposal is asked for one", () => {
  const noPrice = by(run((o) => { o.lines[2].lineTotal = F(null); o.lines[2].unitPrice = F(null); }))["fin.battery"];
  assert.equal(noPrice.result.batteryPrice, null);
  assert.equal(noPrice.result.simplePaybackYears, null);
  assert.ok(noPrice.missing.some((m) => m.item === "battery_price"));
  const noWarranty = by(run((o) => { o.terms.warrantyBatteryYears = F(null); }))["fin.battery"];
  assert.equal(noWarranty.code, "battery_added");
  assert.ok(noWarranty.questions.some((q) => q.code === "q_battery_warranty"));
  const cheap = by(run((o) => { o.lines[2].lineTotal = F(3000); o.lines[2].unitPrice = F(3000); }))["fin.battery"];
  assert.equal(cheap.code, "battery_within_warranty", "3,000 against 3,100 a year on the night basis... or sooner: within ten years");
  const none = by(run(noBattery()))["fin.battery"];
  assert.equal(none, undefined, "no battery, no battery record");
});

test("nothing in the money records is a single precise figure", () => {
  const r = run(null, over());
  for (const rec of r.filter((x) => x.status === "estimated" && ["fin.value", "fin.payback", "fin.flows"].includes(x.id))) {
    const res = rec.result;
    assert.ok(res.scenarios || res.range || res.years, rec.id + " carries scenarios or a range");
  }
  const sun = by(run(null, over({ sun: SUN })));
  assert.ok(sun["fin.payback"].result.years.worst !== sun["fin.payback"].result.years.best);
  // values are whole hundreds (lei), paybacks whole halves: no false precision
  const v = by(run(noBattery()))["fin.value"].result.scenarios;
  for (const k of ["worst", "central", "best"]) for (const x of Object.values(v[k])) assert.equal(x % 100, 0);
  for (const y of Object.values(by(run(noBattery(120000)))["fin.payback"].result.years)) assert.equal((y * 2) % 1, 0);
});
