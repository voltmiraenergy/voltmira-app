// lib/assessPhase5.test.js: Verify Phase 5. Production month by month and across the roofs that are possible, the mounting sent to PVGIS,
// a smart meter's hours on the hourly path, and the money's sensitivity tables, gross against net, and the offer with and without its battery.
// Every offer, roof and meter here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getSolarYield, getHourlyPerKwp, hourOfYearSeries, cacheKey, memoryCache } from "@voltmira/engine/pvgis";
import { economics } from "@voltmira/engine/economics";
import { handleOfferAssess, orientationCases } from "./assessRoute.js";
import { assessOffer, ASSESSMENT_VERSION } from "./assessOffer.js";
import { assessEnergy, monthlyExpected, productionDifferencePct, SEASONS } from "./assessEnergy.js";
import { assessFinancial, SENSITIVITY } from "./assessFinancial.js";
import { rerunFromManifest, sameAssessment } from "./runManifest.js";
import { normalizeOffer, pvgisMounting, MOUNTINGS } from "./offerModel.js";
import { rawGoodOffer, goodOffer, ctxOf, SUN, F } from "./assessFixtures.testutil.js";

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

// an invented sun for 1 kWp, hour by hour in UTC: daylight 04:00 to 18:00, stronger in summer
const PV_HOURS = (() => {
  const out = [];
  DAYS.forEach((d, m) => { const season = 0.5 + 0.5 * Math.sin((Math.PI * (m + 0.5)) / 12); for (let k = 0; k < d; k++) for (let h = 0; h < 24; h++) out.push(h >= 4 && h <= 18 ? Math.round(season * Math.sin((Math.PI * (h - 4)) / 14) * 0.7 * 1e4) / 1e4 : 0); });
  return out;
})();
// an invented home's year: a little all day, more in the evening
const USE_HOURS = Array.from({ length: 8760 }, (_, i) => (i % 24 >= 16 && i % 24 <= 20 ? 1.6 : 0.5));

function fakeFetch(json) {
  const seen = [];
  const f = async (url) => { seen.push(url); return { ok: true, json: async () => json }; };
  f.seen = seen;
  return f;
}
const PVCALC = { inputs: { meteo_data: { radiation_db: "PVGIS-SARAH3", year_min: 2005, year_max: 2023 } }, outputs: { totals: { fixed: { E_y: 1300, SD_y: 50 } }, monthly: { fixed: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, E_m: 100 + i })) } } };

test("the mounting goes to PVGIS: built into the roof asks for its building case; free-standing keeps the URL and the cache it always had", async () => {
  const free = fakeFetch(PVCALC), built = fakeFetch(PVCALC);
  const a = await getSolarYield(47, 28.8, { fetchImpl: free });
  const b = await getSolarYield(47, 28.8, { fetchImpl: built, mounting: "building" });
  assert.ok(!free.seen[0].includes("mountingplace"), "free-standing is PVGIS's default: no parameter");
  assert.ok(built.seen[0].includes("&mountingplace=building"));
  assert.equal(a.mounting, "free");
  assert.equal(b.mounting, "building");
  assert.equal(cacheKey(47, 28.8, {}), "pvgis:47.00:28.80:35:0", "the free-standing key is the one used before the mounting was sent");
  assert.equal(cacheKey(47, 28.8, { mounting: "free" }), "pvgis:47.00:28.80:35:0");
  assert.equal(cacheKey(47, 28.8, { mounting: "building" }), "pvgis:47.00:28.80:35:0:building");
  assert.deepEqual(MOUNTINGS, ["roof", "roof_integrated", "ground", "unknown"]);
  assert.equal(pvgisMounting("roof_integrated"), "building");
  for (const m of ["roof", "ground", "unknown", undefined]) assert.equal(pvgisMounting(m), "free");
});

test("PVGIS's hourly year for 1 kWp: 8,760 UTC hours, 29 February left out, nothing when an hour is missing", async () => {
  const recs = [];
  for (let m = 0; m < 12; m++) for (let d = 1; d <= DAYS[m]; d++) for (let h = 0; h < 24; h++) recs.push({ time: `2019${String(m + 1).padStart(2, "0")}${String(d).padStart(2, "0")}:${String(h).padStart(2, "0")}10`, P: h === 12 ? 650 : 0 });
  const series = hourOfYearSeries(recs);
  assert.equal(series.length, 8760);
  assert.equal(series[12], 0.65, "W for 1 kWp in the hour is kWh per kWp");
  assert.equal(series[13], 0);
  assert.equal(hourOfYearSeries([...recs, { time: "20200229:1210", P: 999 }])[12 + 24 * 59], 0.65, "29 February is not a day of the 365: 1 March keeps its own hour");
  assert.equal(hourOfYearSeries(recs.slice(1)), null);
  const f = fakeFetch({ inputs: { meteo_data: { radiation_db: "PVGIS-SARAH3" } }, outputs: { hourly: recs } });
  const cache = memoryCache();
  const got = await getHourlyPerKwp(47, 28.8, { fetchImpl: f, cache, mounting: "building" });
  assert.ok(f.seen[0].includes("seriescalc") && f.seen[0].includes("&mountingplace=building"));
  assert.equal(got.perKwp.length, 8760);
  assert.equal(got.db, "PVGIS-SARAH3");
  assert.equal((await getHourlyPerKwp(47, 28.8, { fetchImpl: f, cache, mounting: "building" })).source, "cache");
});

test("the roofs tried when the tilt or the direction is not known", () => {
  assert.deepEqual(orientationCases({ angle: 35, aspect: 0, angleGiven: true, aspectGiven: true }), []);
  assert.deepEqual(orientationCases({ angle: 35, aspect: 0, angleGiven: false, aspectGiven: false }), [
    { key: "south", angle: 35, aspects: [0] }, { key: "east_west", angle: 35, aspects: [-90, 90] }, { key: "flat", angle: 10, aspects: [0] },
  ]);
  assert.deepEqual(orientationCases({ angle: 20, aspect: 0, angleGiven: true, aspectGiven: false }), [{ key: "south", angle: 20, aspects: [0] }, { key: "east_west", angle: 20, aspects: [-90, 90] }]);
  assert.deepEqual(orientationCases({ angle: 35, aspect: -90, angleGiven: false, aspectGiven: true }), [{ key: "given", angle: 35, aspects: [-90] }, { key: "flat", angle: 10, aspects: [-90] }]);
});

test("production: the brief's difference, the months and seasons, and a band over every possible roof", () => {
  assert.equal(productionDifferencePct(9000, 8000), 12.5);
  assert.equal(productionDifferencePct(7000, 8000), -12.5);
  assert.equal(productionDifferencePct(null, 8000), null);
  const per = monthlyExpected(8514, SUN.monthlyShape);
  assert.ok(near(per.months.reduce((a, b) => a + b, 0), 8514));
  assert.ok(near(Object.values(per.seasons).reduce((a, b) => a + b, 0), 8514));
  assert.deepEqual(Object.keys(SEASONS), ["winter", "spring", "summer", "autumn"]);
  assert.ok(near(per.seasons.winter, per.months[11] + per.months[0] + per.months[1]));

  const offer = goodOffer();
  const known = assessEnergy(ctxOf(offer)).find((r) => r.id === "energy.production");
  const res = known.result;
  assert.equal(res.differencePct, res.vsExpectedPct, "the brief's formula is the same figure as before, now named");
  assert.equal(res.differencePct, Math.round(((8300 - 6.6 * 1290) / (6.6 * 1290)) * 100));
  assert.equal(res.monthlyKwh.length, 12);
  assert.ok(Math.abs(res.monthlyKwh.reduce((a, b) => a + b, 0) - res.expectedKwh) <= 6);
  assert.equal(res.orientation, null, "a roof that is known has no range");
  assert.ok(known.assumptions.some((a) => a.code === "as_mounting_unknown"), "the offer does not say where the panels go");
  assert.ok(known.limitations.some((l) => l.code === "yearly_claim_only"));

  // the roof is not known: south 1290, east-west 1080, nearly flat 1190
  const range = { cases: [{ key: "south", angle: 35, aspects: [0], yieldPerKwp: 1290 }, { key: "east_west", angle: 35, aspects: [-90, 90], yieldPerKwp: 1080 }, { key: "flat", angle: 10, aspects: [0], yieldPerKwp: 1190 }] };
  const sun = { ...SUN, orientationGiven: false, angleGiven: false, aspectGiven: false, range };
  const low = (o) => { o.claims.annualKwh = F(6.6 * 1080 * 0.95); };
  const lowClaim = goodOffer(low);
  const ranged = assessEnergy(ctxOf(lowClaim, { sun })).find((r) => r.id === "energy.production");
  assert.equal(ranged.code, "prod_in_range", "inside the band of an east-west roof, which is possible");
  assert.deepEqual(ranged.result.range, [Math.round(6.6 * 1080 * 0.92), Math.round(6.6 * 1290 * 1.08)]);
  assert.deepEqual(ranged.result.orientation.expectedRange, [Math.round(6.6 * 1080), Math.round(6.6 * 1290)]);
  assert.equal(ranged.result.orientation.cases.length, 3);
  assert.ok(ranged.assumptions.some((a) => a.code === "as_orientation_range"));
  assert.ok(!ranged.assumptions.some((a) => a.code === "as_orientation_default"), "no roof is silently assumed");
  assert.ok(ranged.inputs.some((i) => i.name === "PVGIS yield, east_west roof" && i.value === 1080));
  // without the range the same claim would have been read against the south roof only
  const unranged = assessEnergy(ctxOf(lowClaim, { sun: { ...SUN, orientationGiven: false } })).find((r) => r.id === "energy.production");
  assert.equal(unranged.code, "prod_in_range", "6,772 kWh is also above 85 % of the south band's bottom");
  assert.ok(unranged.assumptions.some((a) => a.code === "as_orientation_default"), "and then the assumed roof is said");

  for (const [mounting, code] of [["roof", "as_mounting_roof"], ["roof_integrated", "as_mounting_integrated"]]) {
    const r = assessEnergy(ctxOf(offer, { sun: { ...SUN, mounting } })).find((x) => x.id === "energy.production");
    assert.ok(r.assumptions.some((a) => a.code === code), mounting);
  }
  const ground = assessEnergy(ctxOf(offer, { sun: { ...SUN, mounting: "ground" } })).find((x) => x.id === "energy.production");
  assert.ok(!ground.assumptions.some((a) => /^as_mounting/.test(a.code)), "on the ground is PVGIS's free-standing case exactly");
});

test("the money model: one direct-use share for every scenario only when asked, and the horizon's sums add up", () => {
  const prices = { retailDirect: 3.75, retailBattery: 2.94, exportMonthly: Array(12).fill(2.5) };
  const base = { kwp: 6.6, yieldPerKwp: 1290, shape: SUN.monthlyShape, use: { kwhYear: 7000 }, prices, capex: 70000, opexPct: 0.5 };
  assert.deepEqual(economics(base), economics({ ...base, directShare: null }), "without the override nothing changes");
  const forced = economics({ ...base, directShare: 0.6 });
  for (const k of ["worst", "central", "best"]) assert.equal(forced.scenarios[k].directShare, 0.6);
  assert.ok(forced.scenarios.central.value.direct > economics(base).scenarios.central.value.direct);
  const swap = economics({ ...base, battery: { usableKwh: 9 }, replacement: { year: 10, cost: 20000 } });
  for (const k of ["worst", "central", "best"]) {
    const s = swap.scenarios[k];
    assert.ok(near(s.lifetimeNet, s.lifetimeGross - s.lifetimeUpkeep - s.lifetimeReplacement), k);
    assert.equal(s.lifetimeReplacement, 20000);
  }
  // measured hours: the share is measured, so the override does not apply
  const hourly = economics({ ...base, use: { hourly: USE_HOURS, pvHourlyPerKwp: PV_HOURS }, directShare: 0.6 });
  assert.equal(hourly.measured, true);
  assert.equal(hourly.scenarios.central.directShare, null);
});

test("the payback's sensitivity tables, gross against net, and the offer with and without its battery", () => {
  const ctx = ctxOf(goodOffer());
  const fin = assessFinancial(ctx);
  const pb = fin.find((r) => r.id === "fin.payback");
  const s = pb.result.sensitivity;
  assert.deepEqual(s.price.map((x) => x.factor), SENSITIVITY.priceFactors);
  assert.equal(s.price.find((x) => x.factor === 1).years, pb.result.years.central, "today's price is the central payback");
  const years = s.price.map((x) => x.years ?? Infinity);
  for (let i = 1; i < years.length; i++) assert.ok(years[i] <= years[i - 1], "a dearer kWh never makes the payback longer");
  assert.deepEqual(s.directShare.map((x) => x.share), [...SENSITIVITY.directShares, 0.35].sort((a, b) => a - b), "the table holds the central scenario's own share");
  assert.equal(s.directShare.filter((x) => x.central).length, 1, "the central share is marked");
  assert.equal(s.directShare.find((x) => x.central).years, pb.result.years.central);
  assert.equal(pb.result.gross.net, pb.result.gross.firstYear - pb.result.gross.upkeep);
  assert.equal(pb.result.gross.net, pb.result.firstYear.net, "the same first year as before, its parts named");
  assert.equal(pb.result.discounted, false);
  assert.ok(pb.assumptions.some((a) => a.code === "as_not_discounted"));
  for (const k of ["worst", "central", "best"]) {
    const l = pb.result.lifetime[k];
    assert.ok(Math.abs(l.netAfterPrice - (l.net - 72967.2)) <= 100, k);
    assert.ok(l.gross > l.net, "the gross saving is more than the net benefit: upkeep is taken off");
  }

  const bat = fin.find((r) => r.id === "fin.battery");
  assert.deepEqual(bat.result.system.withBattery, pb.result.years, "with the battery is the offer's own payback");
  assert.equal(bat.result.batteryPriceBasis, "with_vat", "the lines are before VAT, the total after");
  assert.equal(bat.result.batteryPrice, 25800, "the battery's 21,500 before VAT is 25,800 with 20 % VAT, on the total's basis");
  assert.equal(bat.result.system.priceWithout, 47200, "72,967.20 less 25,800, at the 100 lei step money is shown at");
  assert.ok(bat.inputs.some((i) => i.name === "VAT rate"), "the VAT rate the battery's price rests on is an input");
  assert.ok(Object.values(bat.result.system.withoutBattery).every((y) => y == null || y > 0));
  assert.deepEqual(bat.result.power, { powerKw: null, hoursToFill: null, heldTo: false });
  assert.ok(bat.limitations.some((l) => l.code === "battery_power_not_stated"));

  const powered = assessFinancial(ctxOf(goodOffer((o) => { o.stated.batteryPowerKw = F(5); }))).find((r) => r.id === "fin.battery");
  assert.equal(powered.result.power.powerKw, 5);
  assert.equal(powered.result.power.hoursToFill, Math.round((10.24 * 0.9 / 5) * 10) / 10);
  assert.equal(powered.result.power.heldTo, false, "the monthly path cannot hold the battery to its power");
  assert.ok(powered.limitations.some((l) => l.code === "battery_power_monthly"));
});

test("the battery's share of the price: on the total's basis, or not read when the lines do not add up to the total", () => {
  const base = assessFinancial(ctxOf(goodOffer())).find((r) => r.id === "fin.battery");
  // the lines already with VAT: they add up to the total as printed
  const gross = assessFinancial(ctxOf(goodOffer((o) => { for (const l of o.lines) { l.unitPrice = F(Math.round(l.unitPrice.value * 1.2 * 100) / 100); l.lineTotal = F(Math.round(l.lineTotal.value * 1.2 * 100) / 100); } }))).find((r) => r.id === "fin.battery");
  assert.equal(gross.result.batteryPriceBasis, "as_price");
  assert.equal(gross.result.batteryPrice, 25800);
  assert.equal(gross.result.system.priceWithout, 47200, "the same offer, the same answer, whichever way its lines are printed");
  assert.deepEqual(gross.result.simplePaybackYears, base.result.simplePaybackYears);
  // a consistent battery line in an offer whose lines do not add up to the total: its own payback uses the line as printed,
  // nothing is taken off the total, and the finding says why
  const off = assessFinancial(ctxOf(goodOffer((o) => { const b = o.lines.find((l) => l.category === "battery"); b.unitPrice = F(2150); b.lineTotal = F(2150); }))).find((r) => r.id === "fin.battery");
  assert.equal(off.result.batteryPriceBasis, "printed");
  assert.equal(off.result.batteryPrice, 2200, "the line as printed, at the 100 lei step");
  assert.ok(off.result.simplePaybackYears, "its own payback is worked out");
  assert.equal(off.result.system, null, "the offer is not priced without the battery");
  assert.ok(off.limitations.some((l) => l.code === "battery_price_basis"));
  assert.ok(!base.limitations.some((l) => /^battery_(price_basis|line_off)$/.test(l.code)));
  // a battery line that contradicts itself (1 x 21,500 read as a 2,150 total, the demo's misread): its price is not used at all, so no
  // payback rests on it, no green verdict, and the sentence names no price
  const misread = assessFinancial(ctxOf(goodOffer((o) => { o.lines.find((l) => l.category === "battery").lineTotal = F(2150); })));
  const mb = misread.find((r) => r.id === "fin.battery");
  assert.equal(mb.result.batteryPriceBasis, "line_off");
  assert.equal(mb.result.batteryPrice, null);
  assert.equal(mb.result.simplePaybackYears, null);
  assert.equal(mb.result.system, null);
  assert.equal(mb.code, "battery_added_unpriced");
  assert.equal(mb.outcome, "attention", "never supported on a price the offer contradicts");
  assert.ok(mb.limitations.some((l) => l.code === "battery_line_off"));
  assert.ok(!mb.missing.some((x) => x.item === "battery_price"), "the price is there, it does not add up: not called missing");
  assert.ok(!misread.find((r) => r.id === "fin.payback").result.batteryReplacement, "no replacement row on that price either");
});

test("a smart meter's hours reach the hourly path: measured, not a scenario", () => {
  const sun = { ...SUN, pvHourlyPerKwp: PV_HOURS, hourlyYear: { year: 2019, db: "PVGIS-SARAH3" } };
  const fin = assessFinancial(ctxOf(goodOffer((o) => { o.stated.batteryPowerKw = F(5); }), { sun, use: { kwhYear: USE_HOURS.reduce((a, b) => a + b, 0), hourly: USE_HOURS } }));
  const flows = fin.find((r) => r.id === "fin.flows");
  assert.equal(flows.code, "flows_measured");
  assert.equal(flows.result.measured, true);
  assert.deepEqual(flows.result.directShares, { worst: null, central: null, best: null }, "no illustrative share on the hourly path");
  assert.ok(flows.assumptions.some((a) => a.code === "as_hourly_measured"));
  assert.ok(!flows.limitations.some((l) => l.code === "no_hourly_data"));
  assert.ok(flows.sources.some((x) => /hourly series/.test(x.name)));
  const pb = fin.find((r) => r.id === "fin.payback");
  assert.equal(pb.result.sensitivity.directShare, null, "the share is measured, so there is no table for it");
  assert.equal(pb.result.sensitivity.measured, true);
  const bat = fin.find((r) => r.id === "fin.battery");
  assert.equal(bat.result.power.heldTo, true, "hour by hour the battery is held to its 5 kW");
  assert.ok(!bat.limitations.some((l) => /^battery_power_/.test(l.code)));
});

test("a meter's hours without PVGIS's hours: added up into measured months, and said", () => {
  const r = assessOffer({ offer: rawGoodOffer(), site: { market: "MD", operator: "premier" }, sun: SUN, use: { hourly: USE_HOURS }, today: "2026-11-05" });
  assert.equal(r.ok, true);
  const a = r.assessment;
  assert.equal(a.version, ASSESSMENT_VERSION);
  assert.equal(ASSESSMENT_VERSION, 3);
  assert.equal(a.use.source, "meter");
  assert.equal(a.use.hourly, true);
  assert.equal(a.use.hourlyPath, false);
  const flows = a.records.find((x) => x.id === "fin.flows");
  assert.equal(flows.code, "flows_ok");
  assert.ok(flows.assumptions.some((n) => n.code === "as_hourly_no_sun"));
  assert.ok(!flows.assumptions.some((n) => n.code === "as_flat_use"), "the months are measured, not spread flat");
});

// ---- through the route, with every outside service replaced

const sunAnswer = (o = {}) => ({ g: { lat: 47.01, lon: 28.86, display: "Chisinau", kind: "house" }, ori: { angle: 35, aspect: 0, given: false, ...o }, precision: "house", yieldPerKwp: 1290, monthlyShape: SUN.monthlyShape, variability: null, losses: { system: 14 } });
const post = (b) => new Request("http://x/api/offer-assess", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const read = async (res) => JSON.parse(await res.text());
const base = (over = {}) => ({ env: {}, ip: "1.2.3.4", limited: async () => false, today: "2026-11-05", sunFor: async () => sunAnswer(), clippingFor: null, climateFor: null, ...over });

test("the route reads PVGIS for the possible roofs, and the manifest keeps them so the check can be run again", async () => {
  const asked = [];
  const yieldFor = async (lat, lon, o) => { asked.push(o); return { yieldPerKwp: o.aspect === 0 ? (o.angle === 10 ? 1190 : 1290) : 1080, monthlyShape: SUN.monthlyShape }; };
  const j = await read(await handleOfferAssess(post({ offer: rawGoodOffer(), site: { market: "MD", operator: "premier", address: "Strada Exemplu 1" }, use: { kwhYear: 7000 } }), base({ yieldFor })));
  assert.equal(j.ok, true);
  assert.equal(j.notices.range, "ok");
  assert.deepEqual(asked, [{ angle: 35, aspect: -90 }, { angle: 35, aspect: 90 }, { angle: 10, aspect: 0 }], "the south roof is the sun already read: not asked again");
  const prod = j.assessment.records.find((r) => r.id === "energy.production");
  assert.deepEqual(prod.result.orientation.cases.map((c) => [c.key, c.yieldPerKwp]), [["south", 1290], ["east_west", 1080], ["flat", 1190]]);
  const fin = j.assessment.records.find((r) => r.id === "fin.flows");
  assert.deepEqual(fin.assumptions.find((a) => a.code === "as_orientation_money").params, { angle: 35, aspect: 0, lessPct: Math.round((1 - 1080 / 1290) * 100) });
  assert.deepEqual(j.assessment.manifest.external.sun.data.range.cases.map((c) => c.key), ["south", "east_west", "flat"]);
  const again = rerunFromManifest(j.assessment.manifest, { offer: normalizeOffer(rawGoodOffer()), site: { market: "MD", operator: "premier", profile: null, kind: "residential", address: "Strada Exemplu 1" }, use: { kwhYear: 7000, billMonth: null, monthly: null, retailPerKwh: null }, tech: null, assumptions: { roundTrip: null } });
  assert.equal(again.ok, true);
  assert.ok(sameAssessment(again.assessment, j.assessment), "the same records from the saved outside data, without a network");

  const down = await read(await handleOfferAssess(post({ offer: rawGoodOffer(), site: { market: "MD", operator: "premier", address: "Strada Exemplu 1" }, use: { kwhYear: 7000 } }), base({ yieldFor: async () => { throw new Error("PVGIS down"); } })));
  assert.equal(down.notices.range, "unavailable");
  const p2 = down.assessment.records.find((r) => r.id === "energy.production");
  assert.equal(p2.result.orientation, null);
  assert.ok(p2.assumptions.some((a) => a.code === "as_orientation_default"), "the assumed roof is said when the others could not be read");
});

test("the route sends the offer's mounting to PVGIS and a meter's hours meet PVGIS's hours", async () => {
  const got = { sun: null, clip: null, series: null };
  const offer = rawGoodOffer(); offer.mounting = "roof_integrated";
  const hourlyBody = { offer, site: { market: "MD", operator: "premier", address: "Strada Exemplu 1", angle: 35, aspect: 0 }, use: { hourly: USE_HOURS } };
  const j = await read(await handleOfferAssess(post(hourlyBody), base({
    sunFor: async (a) => { got.sun = a; return sunAnswer({ given: true }); },
    clippingFor: async (lat, lon, o) => { got.clip = o; return { ratios: [0.6, 0.8, 1], lostPct: [8, 2, 0] }; },
    seriesFor: async (lat, lon, o) => { got.series = o; return { perKwp: PV_HOURS, year: 2019, db: "PVGIS-SARAH3" }; },
    yieldFor: async () => { throw new Error("not asked: the roof is known"); },
  })));
  assert.equal(j.ok, true);
  assert.equal(got.sun.mounting, "building");
  assert.equal(got.clip.mounting, "building");
  assert.deepEqual(got.series, { angle: 35, aspect: 0, mounting: "building" });
  assert.equal(j.notices.range, "none", "tilt and direction given: no range");
  assert.equal(j.notices.hourly, "ok");
  assert.equal(j.assessment.use.hourlyPath, true);
  assert.equal(j.assessment.records.find((r) => r.id === "fin.flows").code, "flows_measured");
  assert.ok(j.assessment.records.find((r) => r.id === "energy.production").assumptions.some((a) => a.code === "as_mounting_integrated"));
  assert.equal(j.assessment.manifest.external.sun.data.pvHourlyPerKwp.length, 8760, "the hours the money used are in the manifest");
  // the same body with an offer that does not say where the panels go sends nothing about mounting
  const plain = { sun: null };
  await handleOfferAssess(post({ ...hourlyBody, offer: rawGoodOffer() }), base({ sunFor: async (a) => { plain.sun = a; return sunAnswer({ given: true }); } }));
  assert.ok(!("mounting" in plain.sun));
});
