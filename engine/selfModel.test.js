// The month by month method (engine.js SELF_MODEL 2, 2026-12-28) and the promise that an offer sent before it keeps its figures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate, quote, defaultEngineSettings, legacyEngineSettings, USE_SHARES } from "./engine.js";
import { economics, USE_SCENARIOS } from "./economics.js";

const E = defaultEngineSettings(), OLD = legacyEngineSettings();
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
const HOME = { market: "MD", kw: 6, price: 0.2313, cons: 5000, batt: false, yieldOverride: 1222, feedOverride: 0.127 };

test("Studio and the independent check on /verify give the same house the same payback, with and without a battery", () => {
  const months = [3.06, 2.74, 2.63, 2.30, 2.39, 2.72, 2.58, 3.00, 3.13, 4.11, 4.55, 3.06].map((v) => v / 19.8);
  for (const battKwh of [0, 5, 10, 20]) for (const [kw, cons] of [[6, 5000], [10, 9000], [3, 7000], [25, 12000]]) {
    const p = { ...HOME, kw, cons, batt: battKwh > 0, battKwh, feedMonthly: months };
    const s = simulate(p, E, "expc");
    const c = economics({ kwp: kw, yieldPerKwp: 1222, use: { kwhYear: cons }, battery: battKwh ? { usableKwh: battKwh * 0.9 } : null, prices: { retailDirect: p.price, exportMonthly: months }, capex: s.cost, opexPct: E.opexPct }).scenarios.central;
    near(s.payback, c.payback, 1e-9);
    near(s.energy.self, c.flows.onSite); near(s.energy.exported, c.flows.totals.x); near(s.energy.imported, c.flows.totals.i);
  }
});

test("the daylight shares are the check's own scenarios", () => {
  const r = USE_SCENARIOS.residential, b = USE_SCENARIOS.business;
  assert.deepEqual(USE_SHARES.household, { pess: r.low, expc: r.mid, opti: r.high });
  assert.deepEqual(USE_SHARES.business, { pess: b.low, expc: b.mid, opti: b.high });
});

test("a battery never covers the winter from the summer's surplus", () => {
  // 6 kWp, 5,000 kWh a year, 10 kWh: the first method said 0 kWh from the grid
  const p = { ...HOME, batt: true, battKwh: 10 };
  near(simulate(p, OLD, "expc").energy.imported, 0, 1e-9);
  const s = simulate(p, E, "expc");
  assert.ok(s.energy.imported > 400, `imports ${s.energy.imported}`);
  for (const m of s.energy.months) assert.ok(m.self <= Math.min(m.prod, m.cons) + 1e-9, "a month cannot use more than it makes or needs");
  // what is made is used, sold or lost in the battery; what is needed comes from the sun or the grid
  near(s.energy.self + s.energy.exported + s.energy.loss, s.prod0);
  near(s.energy.self + s.energy.imported, 5000);
  assert.ok(s.energy.loss > 0);
});

test("identities hold for any house, in every band", () => {
  let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
  for (let i = 0; i < 300; i++) {
    const p = { ...HOME, kw: rnd(0, 40), cons: rnd(0, 30000), batt: rnd(0, 1) > 0.4, battKwh: rnd(0, 40), market: ["MD", "RO", "UA"][i % 3], clientKind: ["household", "sme", "company", null][i % 4],
      ...(i % 5 === 0 ? { useMonthly: true, consMonthly: Array.from({ length: 12 }, () => rnd(0, 3000)) } : {}) };
    for (const b of ["pess", "expc", "opti"]) {
      const s = simulate(p, E, b);
      near(s.energy.self + s.energy.exported + s.energy.loss, s.solar0, 1e-6);
      assert.ok(s.self >= 0 && s.self <= 1 + 1e-9);
      assert.ok(Number.isFinite(s.year1));
    }
  }
});

test("a bigger battery never saves less, and past what the house needs it only costs more", () => {
  let last = -1;
  for (const b of [0, 5, 10, 15, 25]) { const s = simulate({ ...HOME, batt: b > 0, battKwh: b }, E, "expc"); assert.ok(s.energy.self >= last - 1e-9); last = s.energy.self; }
  const a = simulate({ ...HOME, batt: true, battKwh: 30 }, E, "expc"), z = simulate({ ...HOME, batt: true, battKwh: 60 }, E, "expc");
  assert.ok(z.payback == null || z.payback > a.payback);
});

test("a flat profile typed month by month gives what the yearly figure gives", () => {
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const y = simulate(HOME, E, "expc"), m = simulate({ ...HOME, useMonthly: true, consMonthly: days.map((d) => (5000 * d) / 365) }, E, "expc");
  near(y.year1, m.year1);
});

test("an offer sent with the first method keeps every figure it was sent with", () => {
  // computed with the engine as it was on 2026-12-21 (commit 40cb561)
  const flat = quote({ market: "MD", kw: 6, price: 0.18, cons: 5000, batt: false, yieldOverride: 1222, feedOverride: 0.127 }, OLD);
  const batt = quote({ market: "MD", kw: 6, price: 0.18, cons: 5000, batt: true, battKwh: 10, yieldOverride: 1222, feedOverride: 0.127, tariffMode: "differentiated" }, OLD);
  assert.deepEqual([flat.p.payback, flat.e.payback, flat.o.payback].map((v) => +v.toFixed(6)), GOLD.flat);
  assert.deepEqual([batt.p.payback, batt.e.payback, batt.o.payback].map((v) => +v.toFixed(6)), GOLD.batt);
});
const GOLD = {"flat":[6.642474,5.90362,5.401728],"batt":[10.477501,8.822581,7.94729]};
