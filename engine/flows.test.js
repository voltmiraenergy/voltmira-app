import { test } from "node:test";
import assert from "node:assert/strict";
import { DAYS, HOURS, ROUND_TRIP, monthlyProduction, monthlyConsumption, monthFlows, flows, hourlyFlows, checkIdentities, valueOf, projectPayback } from "./flows.js";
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

// ---- the hourly path: use known hour by hour, direct use measured instead of assumed

/** A year of hours from a function of (hour of the day, day of the year). */
const hours = (f) => Array.from({ length: HOURS }, (_, h) => f(h % 24, Math.floor(h / 24)));

test("hourly, worked by hand: a flat load and eight bright hours a day", () => {
  // the sun gives 1 kWh in each of the hours 8 to 15 (8 kWh a day); the home uses 0.5 kWh in every hour (12 kWh a day)
  const pv = hours((hr) => (hr >= 8 && hr < 16 ? 1 : 0)), use = hours(() => 0.5);
  const a = hourlyFlows({ pv, use });
  assert.ok(near(a.totals.s, 4 * 365) && near(a.totals.x, 4 * 365) && near(a.totals.i, 8 * 365), "4 kWh a day used at once, 4 sent back, 8 still bought");
  assert.equal(a.measured, true);
  assert.deepEqual(checkIdentities(a), []);
  // a 4 kWh battery that loses nothing stores the afternoon's 4 kWh surplus and serves 8 evening hours of 0.5 kWh
  const b = hourlyFlows({ pv, use, battery: { usableKwh: 4, roundTrip: 1 } });
  assert.ok(near(b.totals.charged, 4 * 365) && near(b.totals.delivered, 4 * 365) && near(b.totals.x, 0) && near(b.totals.i, 4 * 365) && b.totals.loss < 1e-6);
  // with a round trip of 0.81 a day's 4 kWh comes back as 3.24 kWh, and the 0.76 kWh is reported as a loss
  const c = hourlyFlows({ pv, use, battery: { usableKwh: 4, roundTrip: 0.81 } });
  assert.ok(near(c.totals.charged, 4 * 365) && near(c.totals.delivered, 3.24 * 365, 1e-9) && near(c.totals.loss, 0.76 * 365, 1e-9), `loss ${c.totals.loss}`);
  assert.deepEqual(checkIdentities(c), []);
  // a battery that can move only 0.25 kWh an hour takes 2 kWh of the afternoon's surplus, and sends the other 2 back to the grid
  const d = hourlyFlows({ pv, use, battery: { usableKwh: 4, roundTrip: 1, powerKw: 0.25 } });
  assert.ok(near(d.totals.charged, 2 * 365) && near(d.totals.x, 2 * 365) && near(d.totals.delivered, 2 * 365));
});

test("hourly: a day-time load uses its own sun, which a home-sized scenario would not credit", () => {
  // a workshop that uses 1 kWh in each of the hours 8 to 15, under a sun that gives 1.5 kWh in those hours
  const pv = hours((hr) => (hr >= 8 && hr < 16 ? 1.5 : 0)), use = hours((hr) => (hr >= 8 && hr < 16 ? 1 : 0));
  const measured = hourlyFlows({ pv, use });
  assert.ok(near(measured.totals.s, measured.totals.c), "all of its use falls under the sun: 100 % of the use is direct");
  const scenario = flows({ pv: monthlyProduction({ kwp: 1, yieldPerKwp: measured.totals.p }), use: monthlyConsumption({ kwhYear: measured.totals.c }), directShare: 0.35 });
  assert.ok(measured.totals.s > scenario.totals.s * 2.5, "a 35 % scenario would credit less than half of it");
});

test("property: the identities and the bounds hold hour by hour, with and without a battery", () => {
  const r = rng(99);
  for (let n = 0; n < 12; n++) {
    const pv = hours((hr) => (hr >= 6 && hr < 19 ? r() * 2 : 0)), use = hours(() => r() * 1.2);
    const battery = n % 3 ? { usableKwh: r() * 20, roundTrip: 0.5 + r() * 0.5, powerKw: r() < 0.5 ? 0.5 + r() * 4 : undefined } : null;
    const f = hourlyFlows({ pv, use, battery });
    assert.deepEqual(checkIdentities(f), [], "case " + n);
    assert.ok(f.totals.s <= f.totals.bound + 1e-6 && f.selfShare <= f.physicalShare + 1e-9);
    assert.ok(f.totals.loss >= -1e-9, "losses are never negative");
  }
});

test("hourly: it needs a whole year of hours, and nothing is NaN", () => {
  assert.throws(() => hourlyFlows({ pv: [1, 2, 3], use: [1, 2, 3] }), /8,760/);
  assert.throws(() => hourlyFlows({ pv: Array(HOURS).fill(1), use: null }), /8,760/);
  const f = hourlyFlows({ pv: Array(HOURS).fill(NaN), use: Array(HOURS).fill("x") });
  assert.ok(Number.isFinite(f.totals.s) && Number.isFinite(f.totals.i));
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

test("payback keeps its parts apart: the first year's value, the upkeep, and a battery replaced on the way", () => {
  const pv = Array(12).fill(10000 / 12), use = Array(12).fill(5000);
  const flat = { degr: 0, infl: 0, directShare: 1 };
  const prices = { retailDirect: 2, exportPerKwh: 0 };
  // 100,000 paid, 20,000 a year of value, no upkeep: exactly five years
  const five = projectPayback({ capex: 100000, pv, use, scenario: flat, prices, opexPct: 0 });
  assert.ok(near(five.paybackYears, 5), "got " + five.paybackYears);
  assert.ok(near(five.year1.value.direct, 20000) && five.year1.upkeep === 0, "the first year's value and upkeep are reported on their own");
  const withUpkeep = projectPayback({ capex: 100000, pv, use, scenario: flat, prices, opexPct: 1 });
  assert.ok(near(withUpkeep.year1.upkeep, 1000) && near(withUpkeep.year1Net, 19000), "1 % of the price a year");
  assert.ok(withUpkeep.paybackYears > five.paybackYears);
  // a 30,000 battery replaced at the end of year 3 pushes the payback from 5 to 6.5 years, and takes 30,000 off the lifetime gain
  const swapped = projectPayback({ capex: 100000, pv, use, scenario: flat, prices, opexPct: 0, replacement: { year: 3, cost: 30000 } });
  assert.ok(near(swapped.paybackYears, 6.5), "got " + swapped.paybackYears);
  assert.ok(near(five.lifetimeNet - swapped.lifetimeNet, 30000));
  // one made before the system has paid back changes nothing about when it first does
  const early = projectPayback({ capex: 10000, pv, use, scenario: flat, prices, opexPct: 0, replacement: { year: 5, cost: 30000 } });
  assert.ok(near(early.paybackYears, 0.5));
  // the year can be given by a function (the hourly path uses this) and gives the same answer as the arrays
  const viaRun = projectPayback({ capex: 100000, scenario: flat, prices, opexPct: 0, run: (k) => flows({ pv: pv.map((v) => v * k), use, directShare: 1 }) });
  assert.ok(near(viaRun.paybackYears, five.paybackYears));
});

test("the model's own assumptions are the ones the docs name", () => {
  assert.equal(ROUND_TRIP, 0.9);
  assert.equal(HOURS, 8760);
});
