import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessFinancial } from "./assessFinancial.js";
import { goodOffer, ctxOf, F, U, FLAT_SUN, FLAT_REGISTER, SUN } from "./assessFixtures.testutil.js";

// A plain case to work by hand: 6.6 kWp over flat months (709.5 kWh each, 8,514 a year), 600 kWh used every month (7,200 a year),
// retail 3.75, a flat buy-back of 2.5, no battery, and a price of 10,000.
const noBattery = (price = 10000) => (o) => { o.lines.splice(2, 1); o.stated.batteryKwhNominal = F(null); o.stated.priceTotal = F(price); o.claims.annualKwh = F(null); o.claims.annualSavings = F(null); o.claims.paybackYears = F(null); };
const over = (extra = {}) => ({ sun: FLAT_SUN, register: FLAT_REGISTER, use: { kwhYear: null, monthly: Array(12).fill(600) }, ...extra });
const run = (mutate, o = over()) => assessFinancial(ctxOf(goodOffer(mutate), o));
const by = (recs) => Object.fromEntries(recs.map((r) => [r.id, r]));

test("the flows, worked by hand: direct use is 35 % of the use, the rest of the sun is exported", () => {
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
  // the direct-use shares are visible, named assumptions
  assert.deepEqual(f.inputs.filter((i) => i.name.startsWith("direct share")).map((i) => [i.value, i.grade]), [[0.25, "assumption"], [0.35, "assumption"], [0.5, "assumption"]]);
  assert.ok(f.assumptions.some((a) => a.code === "as_direct_share" && a.params.mid === 0.35));
  assert.ok(f.limitations.some((l) => l.code === "no_hourly_data"));
  assert.ok(!f.assumptions.some((a) => a.code === "as_flat_use"), "measured months need no flat-use assumption");
});

test("the household's own description sets the central case", () => {
  const home = by(run(noBattery(), over({ site: { profile: "home" } })))["fin.flows"].result;
  assert.equal(home.directShares.central, 0.5);
  assert.equal(home.scenarios.central.directKwh, 3600);
  const away = by(run(noBattery(), over({ site: { profile: "away" } })))["fin.flows"].result;
  assert.equal(away.directShares.central, 0.25);
});

test("the value of a year, worked by hand, for the three scenarios", () => {
  const v = by(run(noBattery()))["fin.value"];
  assert.equal(v.status, "estimated");
  // central: 2,520 x 3.75 + 5,994 x 2.5 = 9,450 + 14,985
  assert.deepEqual(v.result.scenarios.central, { direct: 9450, battery: 0, export: 14985, total: 24435 });
  // worst: 1,800 x 3.75 + 6,032.88 x 2.5; best: 3,600 x 3.75 + 5,595.12 x 2.5
  assert.equal(v.result.scenarios.worst.total, 21832);
  assert.equal(v.result.scenarios.best.total, 27488);
  assert.deepEqual(v.result.range, [21832, 27488]);
  assert.equal(v.result.unit, "MDL/year");
  assert.ok(v.inputs.some((i) => i.name.startsWith("retail price avoided") && i.grade === "public_data"));
  assert.ok(v.assumptions.some((a) => a.code === "as_mechanism_net_billing"));
  assert.ok(v.limitations.some((l) => l.code === "mechanism_unverified"));
  assert.ok(v.limitations.some((l) => l.code === "vat_unrecorded"));
  assert.equal(v.sources[0].name, "test table");
});

test("a price the person pays per kWh replaces the register's retail rate, and is theirs", () => {
  const own = by(run(noBattery(), over({ use: { kwhYear: null, monthly: Array(12).fill(600), retailPerKwh: 3.5 } })))["fin.value"];
  assert.equal(own.result.scenarios.central.direct, 8820, "2,520 x 3.5");
  assert.ok(own.inputs.some((i) => i.name === "your price per kWh" && i.grade === "user_entered"));
  assert.ok(!own.limitations.some((l) => l.code === "vat_unrecorded"), "their price is theirs, VAT and all");
});

test("the payback is a range across scenarios, never one figure, and says what moves it", () => {
  const p = by(run(noBattery(10000)))["fin.payback"];
  assert.equal(p.status, "estimated");
  // central: year-1 value 24,435 less 50 of upkeep pays back 10,000 in 10,000 / 24,385 = 0.41 years
  assert.deepEqual(p.result.years, { worst: 0.5, central: 0.4, best: 0.4 });
  assert.deepEqual(p.result.range, [0.4, 0.5]);
  assert.equal(p.result.horizon, 25);
  assert.deepEqual(p.result.beyondHorizon, { worst: false, central: false, best: false });
  assert.deepEqual(Object.keys(p.result.exportSensitivity), ["register", "half", "atRetail"]);
  assert.ok(p.result.exportSensitivity.half >= p.result.exportSensitivity.register, "a lower surplus price never shortens it");
  assert.ok(p.result.exportSensitivity.atRetail <= p.result.exportSensitivity.register, "valuing the surplus at retail never lengthens it");
  assert.ok(p.assumptions.some((a) => a.code === "as_upkeep" && a.params.pct === 0.5));
  assert.ok(p.assumptions.some((a) => a.code === "as_no_subsidy"));
  assert.ok(p.limitations.some((l) => l.code === "mechanism_unverified"), "under the rule VoltMira currently assumes (unverified)");
  // a realistic price spreads the range, in the order worst, central, best
  const real = by(run(noBattery(120000)))["fin.payback"].result;
  assert.ok(real.years.worst > real.years.central && real.years.central > real.years.best, JSON.stringify(real.years));
  assert.ok(real.range[0] < real.range[1]);
});

test("a payback that is not reached within 25 years is null, not a number", () => {
  const p = by(run(noBattery(900000)))["fin.payback"].result;
  assert.deepEqual(p.years, { worst: null, central: null, best: null });
  assert.deepEqual(p.beyondHorizon, { worst: true, central: true, best: true });
});

test("the claimed payback is placed against the whole range", () => {
  const claim = (years, price = 120000) => by(run((o) => { noBattery(price)(o); o.claims.paybackYears = F(years); }))["fin.payback"];
  const range = claim(5).result.years;   // best .. worst for this price
  assert.equal(claim(range.best * 0.5).code, "payback_far_faster");
  assert.equal(claim(range.best * 0.5).outcome, "problem", "under 70 % of our most optimistic case");
  assert.equal(claim(range.best * 0.85).code, "payback_faster");
  assert.equal(claim(range.best * 0.85).outcome, "attention");
  assert.equal(claim((range.best + range.worst) / 2).code, "payback_in_range");
  assert.equal(claim(range.worst * 1.5).code, "payback_slower");
  assert.equal(claim(range.worst * 1.5).outcome, "ok", "a more cautious claim is not a problem");
  assert.equal(claim(null).code, "payback_range");
  assert.deepEqual(claim(range.best * 0.5).questions.map((q) => q.code), ["q_payback_basis"]);
  // with no payback stated, one is made from the price and the claimed saving
  const derived = by(run((o) => { noBattery(120000)(o); o.claims.annualSavings = F(24000); }))["fin.payback"];
  assert.equal(derived.result.claimedYears, 5, "120,000 / 24,000");
});

test("a claimed saving is solved for the share of the sun it says is used at home, and placed against what is possible", () => {
  const claim = (saving, kwh = 8514) => by(run((o) => { noBattery()(o); o.claims.annualKwh = F(kwh); o.claims.annualSavings = F(saving); }))["fin.claim"];
  // 8,514 kWh at retail 3.75 and buy-back 2.5: a 40 % share saves 8,514 x (0.4 x 3.75 + 0.6 x 2.5) = 25,542
  const within = claim(25542);
  assert.deepEqual([within.code, within.outcome, within.result.impliedSharePct], ["claim_within", "ok", 40]);
  assert.deepEqual(within.result.scenarioSharePct, [21, 42], "25 % and 50 % of the use, over the production");
  assert.equal(within.result.physicalSharePct, 85);
  assert.deepEqual([within.result.retailPerKwh, within.result.buybackPerKwh, within.result.productionFrom], [3.75, 2.5, "claim"]);
  assert.deepEqual([claim(30000).code, claim(30000).outcome], ["claim_above_scenarios", "attention"], "possible, but above every scenario (55 %)");
  assert.deepEqual(claim(30000).questions.map((q) => q.code), ["q_fin_basis"]);
  const impossible = claim(30863);
  assert.deepEqual([impossible.code, impossible.outcome, impossible.result.impliedSharePct], ["claim_impossible", "problem", 90], "it would need more use than the home has");
  const exceeds = claim(34056);
  assert.deepEqual([exceeds.code, exceeds.outcome], ["claim_exceeds_retail", "problem"], "each produced kWh worth more than the retail price");
  assert.deepEqual([claim(22349).code, claim(22349).outcome], ["claim_below_scenarios", "ok"], "cautious");
  assert.deepEqual([claim(17028).code, claim(17028).outcome], ["claim_below_value", "ok"], "below even selling it all");
  // without a claimed production the PVGIS figure stands in, and the record says so
  assert.equal(by(run((o) => { noBattery()(o); o.claims.annualSavings = F(25542); }))["fin.claim"].result.productionFrom, "pvgis");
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
  // 24,435 MDL at 19.8 MDL per EUR
  assert.ok(Math.abs(eur["fin.value"].result.scenarios.central.total - 24435 / 19.8) < 2);
});

test("the proposal's own tariff and self-consumption figures are compared with the register and the scenarios", () => {
  const t = (v) => by(run((o) => { noBattery()(o); o.claims.tariffPerKwh = F(v); }))["fin.stated_tariff"];
  assert.deepEqual([t(3.75).code, t(3.75).outcome], ["tariff_ok", "ok"]);
  assert.deepEqual([t(4.5).code, t(4.5).outcome, t(4.5).result.ratio], ["tariff_high", "attention", 1.2]);
  assert.deepEqual(t(4.5).questions.map((q) => q.code), ["q_fin_tariff"]);
  const s = (pct) => by(run((o) => { noBattery()(o); o.claims.selfConsumptionPct = F(pct); }))["fin.stated_selfshare"];
  assert.equal(s(30).code, "selfshare_within");
  assert.deepEqual([s(60).code, s(60).outcome], ["selfshare_above_scenarios", "attention"]);
  assert.deepEqual([s(90).code, s(90).outcome], ["selfshare_impossible", "problem"]);
  assert.equal(s(10).code, "selfshare_below_scenarios");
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
  assert.equal(b.result.batteryPrice, 21500);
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
});
