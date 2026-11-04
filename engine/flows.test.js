import { test } from "node:test";
import assert from "node:assert/strict";
import { DAYS, PROFILES, DIRECT_SHARE, ROUND_TRIP, monthlyProduction, monthlyConsumption, monthFlows, flows, checkIdentities, valueOf, scenarioSet, projectPayback, impliedSelfShare, classifyClaim } from "./flows.js";
import { SOLAR_SEASON } from "./engine.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const sum = (a) => a.reduce((x, y) => x + y, 0);
// a small deterministic generator, so the property tests are the same on every run
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test("production is the yield times the size, spread by the monthly shape", () => {
  const shape = [0.3, 0.4, 0.6, 0.8, 1, 1.1, 1.1, 1, 0.8, 0.6, 0.4, 0.25]; // sums to 8.35, not 12: it is normalised
  const pv = monthlyProduction({ kwp: 6.6, yieldPerKwp: 1300, shape });
  assert.ok(near(sum(pv), 6.6 * 1300), "the months add up to the year");
  assert.ok(near(pv[5] / pv[0], 1.1 / 0.3), "in the proportion of the shape");
  assert.ok(near(sum(monthlyProduction({ kwp: 6.6, yieldPerKwp: 1300, shape, factor: 0.92 })), 6.6 * 1300 * 0.92));
  assert.ok(near(sum(monthlyProduction({ kwp: 5, yieldPerKwp: 1200 })), 6000), "no shape: the engine's season");
  assert.equal(monthlyProduction({ kwp: 5, yieldPerKwp: 1200, shape: [1, 2] })[5] > 0, true, "a shape that is not twelve numbers is ignored");
  assert.ok(near(monthlyProduction({ kwp: 5, yieldPerKwp: 1200 })[0], 6000 * SOLAR_SEASON[0] / SOLAR_SEASON.reduce((a, b) => a + b, 0)));
  assert.deepEqual(monthlyProduction({ kwp: -1, yieldPerKwp: 1200 }).every((v) => v === 0), true, "a negative size is nothing");
});

test("consumption is the twelve measured months, else the year spread by days", () => {
  const m = monthlyConsumption({ kwhYear: 7300 });
  assert.ok(near(sum(m), 7300));
  assert.ok(near(m[1] / m[0], 28 / 31), "February is shorter");
  const measured = [600, 550, 500, 450, 400, 380, 420, 410, 430, 480, 540, 620];
  assert.deepEqual(monthlyConsumption({ kwhYear: 1, monthly: measured }), measured);
  assert.ok(near(sum(monthlyConsumption({ kwhYear: 7300, monthly: [1, 2, 3] })), 7300), "not twelve months: the annual figure");
  assert.ok(near(sum(monthlyConsumption({ kwhYear: 7300, monthly: measured.map((x, i) => (i === 3 ? -5 : x)) })), 7300), "a negative month is refused as a whole");
  assert.equal(sum(monthlyConsumption({})), 0);
});

test("one month, worked by hand: no battery, then a 10 kWh battery", () => {
  // P 500, C 300, 30 days, 35 % of the use coincides: S = min(500, 105) = 105; surplus 395; load left 195
  const a = monthFlows({ p: 500, c: 300, days: 30, directShare: 0.35 });
  assert.deepEqual([a.s, a.x, a.i, a.charged, a.delivered, a.loss, a.bound], [105, 395, 195, 0, 0, 0, 300]);
  // battery: usable 10, round trip 0.81, so 0.9 each way; per day: surplus 13.17 x 0.9 = 11.85, load 6.5 / 0.9 = 7.22, capacity 10 -> 7.22 kWh stored
  const b = monthFlows({ p: 500, c: 300, days: 30, directShare: 0.35, battery: { usableKwh: 10, roundTrip: 0.81 } });
  assert.ok(near(b.delivered, 195), "it serves all the load that was left");
  assert.ok(near(b.charged, (7.2222222 / 0.9) * 30, 1e-6), "and took " + b.charged.toFixed(2) + " kWh of surplus to do it");
  assert.ok(near(b.loss, b.charged - b.delivered) && b.loss > 0, "the losses are reported: " + b.loss.toFixed(2) + " kWh");
  assert.ok(near(b.x, 395 - b.charged) && near(b.i, 0));
  assert.ok(near(b.p, b.s + b.x + b.charged) && near(b.c, b.s + b.i + b.delivered));
});

test("edges: no use, no sun, no battery size, a share outside 0 to 1", () => {
  const none = monthFlows({ p: 400, c: 0, days: 31, directShare: 0.35, battery: { usableKwh: 10 } });
  assert.deepEqual([none.s, none.x, none.charged, none.delivered], [0, 400, 0, 0], "nothing to use: all of it is exported");
  const dark = monthFlows({ p: 0, c: 400, days: 31, directShare: 0.35, battery: { usableKwh: 10 } });
  assert.deepEqual([dark.s, dark.i, dark.charged], [0, 400, 0], "no sun: all of it is imported");
  assert.deepEqual(monthFlows({ p: 400, c: 300, days: 31, directShare: 0.35, battery: { usableKwh: 0 } }), monthFlows({ p: 400, c: 300, days: 31, directShare: 0.35 }));
  assert.equal(monthFlows({ p: 400, c: 300, days: 31, directShare: 7 }).s, 300, "a share above 1 is 1");
  assert.equal(monthFlows({ p: 400, c: 300, days: 31, directShare: -1 }).s, 0, "and below 0 is 0");
  assert.ok(Number.isFinite(monthFlows({ p: NaN, c: "x", days: 30, directShare: NaN }).s), "nothing is NaN");
  assert.ok(monthFlows({ p: 500, c: 300, days: 30, directShare: 0.35, battery: { usableKwh: 10, roundTrip: 1 } }).loss < 1e-9, "a perfect battery loses nothing");
});

test("property: the identities and the bounds hold for any inputs", () => {
  const r = rng(20261104);
  for (let n = 0; n < 600; n++) {
    const pv = DAYS.map(() => r() * 1500), use = DAYS.map(() => r() * 1200);
    const battery = r() < 0.6 ? { usableKwh: r() * 30, roundTrip: 0.5 + r() * 0.5 } : null;
    const f = flows({ pv, use, directShare: r(), battery });
    assert.deepEqual(checkIdentities(f), [], "case " + n);
    assert.ok(f.totals.s <= f.totals.bound + 1e-6, "S never above min(P, C)");
    assert.ok(f.selfShare <= f.physicalShare + 1e-9, "the share used at home never above the physical ceiling");
    assert.ok(f.totals.loss >= -1e-9 && near(f.totals.loss, f.totals.charged - f.totals.delivered));
    assert.ok(near(f.totals.p, f.totals.s + f.totals.x + f.totals.charged) && near(f.totals.c, f.totals.s + f.totals.i + f.totals.delivered), "the year too");
  }
});

test("property: a bigger battery never raises exports, and a bigger direct share never lowers use at home", () => {
  const r = rng(7);
  for (let n = 0; n < 200; n++) {
    const pv = DAYS.map(() => r() * 1500), use = DAYS.map(() => r() * 1200), share = r(), rt = 0.6 + r() * 0.4;
    let lastX = Infinity;
    for (const kwh of [0, 2, 5, 10, 20, 40]) {
      const f = flows({ pv, use, directShare: share, battery: { usableKwh: kwh, roundTrip: rt } });
      assert.ok(f.totals.x <= lastX + 1e-6, `export falls as the battery grows (${kwh} kWh)`);
      lastX = f.totals.x;
    }
    let lastS = -1;
    for (const sh of [0.1, 0.25, 0.35, 0.5, 0.8]) {
      const f = flows({ pv, use, directShare: sh });
      assert.ok(f.totals.s >= lastS - 1e-9, "direct use grows with the share");
      lastS = f.totals.s;
    }
  }
});

test("the checker catches a broken year", () => {
  const f = flows({ pv: DAYS.map(() => 500), use: DAYS.map(() => 300), directShare: 0.35 });
  assert.deepEqual(checkIdentities(f), []);
  f.months[3].x += 50;
  assert.match(checkIdentities(f).join(" | "), /month 4: P is not S \+ X \+ charged/);
  f.months[3].i = -2;
  assert.match(checkIdentities(f).join(" | "), /i is negative/);
});

test("value: purchases avoided, what the battery delivered, and the export, each priced on its own", () => {
  const f = flows({ pv: DAYS.map(() => 500), use: DAYS.map(() => 300), directShare: 0.35, battery: { usableKwh: 10, roundTrip: 0.81 } });
  const v = valueOf(f, { retailDirect: 3.75, retailBattery: 2.94, exportPerKwh: 2.5 });
  assert.ok(near(v.direct, f.totals.s * 3.75) && near(v.battery, f.totals.delivered * 2.94) && near(v.export, f.totals.x * 2.5));
  assert.ok(near(v.total, v.direct + v.battery + v.export));
  const monthly = valueOf(f, { retailDirect: 3.75, exportPerKwh: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] });
  assert.ok(near(monthly.export, f.months.reduce((a, m, i) => a + m.x * (i + 1), 0)), "monthly buy-back prices apply month by month");
  assert.ok(near(monthly.battery, f.totals.delivered * 3.75), "the battery is priced like direct use when no other rate is given");
});

test("payback, worked by hand, and what moves it", () => {
  // 10,000 kWh a year in twelve equal months, all of it used at home, worth 2 a kWh, no upkeep, no change over time: 10,000 / 20,000 = half a year
  const pv = Array(12).fill(10000 / 12), use = Array(12).fill(5000);
  const flat = { degr: 0, infl: 0, directShare: 1 };
  const prices = { retailDirect: 2, exportPerKwh: 0 };
  const pb = projectPayback({ capex: 10000, pv, use, scenario: flat, prices, opexPct: 0 });
  assert.ok(near(pb.paybackYears, 0.5), "got " + pb.paybackYears);
  assert.ok(near(pb.year1Net, 20000));
  assert.equal(projectPayback({ capex: 0, pv, use, scenario: flat, prices }).paybackYears, 0, "nothing to pay back");
  assert.equal(projectPayback({ capex: 1e9, pv, use, scenario: flat, prices }).paybackYears, null, "not within 25 years is null, not a number");
  assert.equal(projectPayback({ capex: 10000, pv: Array(12).fill(0), use, scenario: flat, prices }).paybackYears, null, "no production never pays back");
  // upkeep and ageing lengthen it; a dearer kWh and a bigger share shorten it
  const base = projectPayback({ capex: 120000, pv, use: Array(12).fill(400), scenario: { degr: 0.5, infl: 3, directShare: 0.35 }, prices: { retailDirect: 3.75, exportPerKwh: 2.5 } });
  const worse = projectPayback({ capex: 120000, pv, use: Array(12).fill(400), scenario: { degr: 0.8, infl: 0, directShare: 0.35 }, prices: { retailDirect: 3.75, exportPerKwh: 2.5 } });
  const dearer = projectPayback({ capex: 120000, pv, use: Array(12).fill(400), scenario: { degr: 0.5, infl: 3, directShare: 0.35 }, prices: { retailDirect: 5, exportPerKwh: 2.5 } });
  const bigger = projectPayback({ capex: 120000, pv, use: Array(12).fill(400), scenario: { degr: 0.5, infl: 3, directShare: 0.5 }, prices: { retailDirect: 3.75, exportPerKwh: 2.5 } });
  assert.ok(worse.paybackYears > base.paybackYears, "ageing and flat prices lengthen it");
  assert.ok(dearer.paybackYears < base.paybackYears, "a dearer retail kWh shortens it");
  assert.ok(bigger.paybackYears < base.paybackYears, "more direct use shortens it");
  assert.ok(base.paybackYears > 0 && base.paybackYears < 25);
});

test("the scenario set is a range: pessimistic, central, optimistic, in that order of payback", () => {
  const s = scenarioSet();
  assert.deepEqual([s.worst.ym, s.central.ym, s.best.ym], [0.92, 1, 1.08], "the engine's planning band");
  assert.deepEqual([s.worst.directShare, s.central.directShare, s.best.directShare], [0.25, 0.35, 0.5]);
  assert.equal(scenarioSet("home").central.directShare, PROFILES.home, "the household's own description sets the central case");
  assert.equal(scenarioSet("nobody knows").central.directShare, DIRECT_SHARE.mid);
  const pv0 = monthlyProduction({ kwp: 6.6, yieldPerKwp: 1300 }), use = monthlyConsumption({ kwhYear: 7000 });
  const run = (sc) => projectPayback({ capex: 70000, pv: pv0.map((v) => v * sc.ym), use, scenario: sc, prices: { retailDirect: 3.75, exportPerKwh: 2.5 } }).paybackYears;
  const [w, c, b] = [run(s.worst), run(s.central), run(s.best)];
  assert.ok(w > c && c > b, `worst ${w}, central ${c}, best ${b}`);
});

test("a claimed saving implies a self-consumed share, and the share is classed", () => {
  // 8,000 kWh, retail 3.75, buy-back 2.5: a 40 % share saves 8,000 x (0.4 x 3.75 + 0.6 x 2.5) = 24,000
  assert.ok(near(impliedSelfShare({ savingPerYear: 24000, productionKwh: 8000, retail: 3.75, exportPerKwh: 2.5 }), 0.4));
  assert.ok(near(impliedSelfShare({ savingPerYear: 8000 * 2.5, productionKwh: 8000, retail: 3.75, exportPerKwh: 2.5 }), 0), "everything sold: no self-use");
  assert.ok(near(impliedSelfShare({ savingPerYear: 8000 * 3.75, productionKwh: 8000, retail: 3.75, exportPerKwh: 2.5 }), 1), "everything used at retail");
  assert.equal(impliedSelfShare({ savingPerYear: 1, productionKwh: 0, retail: 3.75, exportPerKwh: 2.5 }), null);
  assert.equal(impliedSelfShare({ savingPerYear: 1, productionKwh: 8000, retail: 2, exportPerKwh: 2.5 }), null, "a buy-back above retail has no implied share");
  const b = { physical: 0.7, low: 0.25, high: 0.5 };
  assert.equal(classifyClaim(1.2, b), "exceeds_retail");
  assert.equal(classifyClaim(0.9, b), "impossible");
  assert.equal(classifyClaim(0.6, b), "above_scenarios");
  assert.equal(classifyClaim(0.52, b), "within", "a little over the range is inside the tolerance");
  assert.equal(classifyClaim(0.4, b), "within");
  assert.equal(classifyClaim(0.1, b), "below_scenarios");
  assert.equal(classifyClaim(-0.1, b), "below_value");
  assert.equal(classifyClaim(null, b), null);
});

test("the model's own assumptions are the ones the docs name", () => {
  assert.deepEqual(PROFILES, { away: 0.25, mixed: 0.35, home: 0.5 });
  assert.equal(ROUND_TRIP, 0.9);
});
