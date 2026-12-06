import { test } from "node:test";
import assert from "node:assert/strict";
import { ECON_VERSION, SITE_KINDS, USE_SCENARIOS, PROFILES, scenarioSet, economics, sensitivities, compareSaving, comparePayback, moneyOutcome, roundMoney, roundValue, roundYears, weightedPrice } from "./economics.js";
import { HOURS, checkIdentities } from "./flows.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const sum = (a) => a.reduce((x, y) => x + y, 0);
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hours = (f) => Array.from({ length: HOURS }, (_, h) => f(h % 24, Math.floor(h / 24)));

// A 6 kWp roof that gives 1,220 kWh per kWp in twelve equal months (7,320 kWh), 7,000 kWh of use, retail 3.75, a flat 2.5 for the surplus.
const PRICES = { retailDirect: 3.75, exportMonthly: Array(12).fill(2.5) };
const BASE = { kwp: 6, yieldPerKwp: 1220, shape: Array(12).fill(1), use: { kwhYear: 7000 }, prices: PRICES };

test("the scenarios differ by kind of property, and none of them is a limit", () => {
  const share = (kind, profile) => Object.values(scenarioSet({ kind, profile })).map((s) => s.directShare);
  assert.deepEqual(share("residential"), [0.25, 0.35, 0.5]);
  assert.deepEqual(share("business"), [0.45, 0.6, 0.75]);
  assert.deepEqual(share("farm"), [0.3, 0.45, 0.6]);
  assert.deepEqual(share("commercial"), [0.4, 0.55, 0.7]);
  for (const k of SITE_KINDS) { const u = USE_SCENARIOS[k]; assert.ok(u.low < u.mid && u.mid <= u.high && u.high < 1, `${k}: cautious, central, generous, and the generous one is below the physical 100 %`); }
  assert.notDeepEqual(share("business"), share("residential"), "the same percentages are not applied to every property");
  assert.equal(scenarioSet({ kind: "residential", profile: "home" }).central.directShare, PROFILES.home, "a household's own description of its day sets its central case");
  assert.equal(scenarioSet({ kind: "business", profile: "home" }).central.directShare, 0.6, "and does not apply to a business");
  assert.deepEqual(share("no such kind"), share("residential"), "an unknown kind is a home");
  const bands = (kind) => Object.values(scenarioSet({ kind })).map((s) => [s.ym, s.degr, s.infl]);
  assert.deepEqual(bands("farm"), bands("residential"), "production, ageing and price growth are the engine's bands whatever the property");
  assert.deepEqual(Object.values(scenarioSet({ measured: true })).map((s) => s.directShare), [null, null, null], "measured use needs no share");
});

test("a home, worked by hand: the flows first, then what each is worth", () => {
  const r = economics(BASE);
  const c = r.scenarios.central;
  // central: production 7,320; 35 % of the 7,000 kWh used falls under the sun (2,450), the other 4,870 kWh goes to the grid
  assert.ok(near(c.flows.totals.p, 7320) && near(c.flows.totals.s, 2450) && near(c.flows.totals.x, 4870) && near(c.flows.totals.i, 4550));
  assert.ok(near(c.value.direct, 2450 * 3.75) && near(c.value.export, 4870 * 2.5) && c.value.battery === 0 && near(c.value.total, 9187.5 + 12175));
  // the cautious scenario has 0.92 of the production and 25 % direct use; the generous one 1.08 and 50 %
  assert.ok(near(r.scenarios.worst.flows.totals.s, 1750) && near(r.scenarios.worst.flows.totals.p, 7320 * 0.92));
  assert.ok(near(r.scenarios.best.flows.totals.s, 3500) && near(r.scenarios.best.flows.totals.p, 7320 * 1.08));
  assert.ok(r.scenarios.worst.value.total < c.value.total && c.value.total < r.scenarios.best.value.total);
  assert.equal(r.version, ECON_VERSION);
  assert.equal(r.measured, false);
  assert.equal(c.payback, null, "no price, no payback");
});

test("the same roof and the same use are worth more to a business that works in daylight than to a home that is empty by day", () => {
  const value = (kind, profile) => economics({ ...BASE, kind, profile, only: ["central"] }).scenarios.central.value.total;
  const away = value("residential", "away"), home = value("residential", "home"), shop = value("business"), farm = value("farm"), site = value("commercial");
  assert.ok(away < home && home < shop, `${away} < ${home} < ${shop}`);
  assert.ok(near(shop, 4200 * 3.75 + 3120 * 2.5), "60 % of the use under the sun: 4,200 kWh used, 3,120 sent back");
  assert.ok(near(farm, 3150 * 3.75 + 4170 * 2.5) && near(site, 3850 * 3.75 + 3470 * 2.5));
});

test("a proposal's own production replaces the planning band, so the scenarios differ only in how the energy is used", () => {
  const r = economics({ ...BASE, annualKwh: 8300 });
  for (const k of ["worst", "central", "best"]) assert.ok(near(r.scenarios[k].flows.totals.p, 8300), `${k}: the promised 8,300 kWh in every scenario`);
  assert.ok(near(r.scenarios.worst.flows.totals.s, 1750) && near(r.scenarios.best.flows.totals.s, 3500));
  assert.ok(near(r.scenarios.best.value.total, 3500 * 3.75 + 4800 * 2.5), "25,125 for the generous direct use");
  // an inverter that cuts off part of the year takes it off the production, but not off a promised figure
  const clipped = economics({ ...BASE, clipLossPct: 5, only: ["central"] });
  assert.ok(near(clipped.scenarios.central.flows.totals.p, 7320 * 0.95));
  assert.ok(near(economics({ ...BASE, annualKwh: 8300, clipLossPct: 5, only: ["central"] }).scenarios.central.flows.totals.p, 8300));
});

test("measured hourly use replaces the scenarios: a property with a day-time load, and a home that is out by day", () => {
  // the sun gives the whole year's yield in the hours 8 to 15 (a shape per kWp)
  const sun = hours((hr) => (hr >= 8 && hr < 16 ? 1 : 0));
  const workshop = hours((hr) => (hr >= 8 && hr < 16 ? 1.2 : 0)), empty = hours((hr) => (hr < 7 || hr >= 18 ? 0.8 : 0.1));
  const a = economics({ ...BASE, use: { hourly: workshop, pvHourlyPerKwp: sun }, kind: "business", only: ["central"] });
  const b = economics({ ...BASE, use: { hourly: empty, pvHourlyPerKwp: sun }, kind: "residential", only: ["central"] });
  assert.equal(a.measured, true);
  assert.equal(a.scenarios.central.directShare, null, "no assumed share on the measured path");
  assert.deepEqual(checkIdentities(a.scenarios.central.flows), []);
  assert.ok(near(a.scenarios.central.flows.totals.p, 7320), "the sun's hours are scaled to the typical year's yield");
  // the workshop uses 1.2 kWh x 8 h x 365 = 3,504 kWh, all of it under the sun; the other home uses little by day
  assert.ok(near(a.scenarios.central.flows.totals.s, 3504), "all of the workshop's use is direct");
  assert.ok(a.scenarios.central.flows.totals.s > b.scenarios.central.flows.totals.s * 3);
  // the measured share of the production is what it is, not a scenario: it is the same under the cautious and the generous band up to the band itself
  const spread = economics({ ...BASE, use: { hourly: workshop, pvHourlyPerKwp: sun }, kind: "business" });
  assert.ok(spread.scenarios.worst.flows.totals.s <= spread.scenarios.best.flows.totals.s);
  assert.ok(near(spread.scenarios.worst.flows.totals.c, spread.scenarios.best.flows.totals.c));
});

test("with a price the payback comes out per scenario, in the order worst, central, best", () => {
  // 10 kWp x 1,000 on a very large use: everything the roof makes is used at home, at 2 a kWh, so 20,000 a year; upkeep off
  const r = economics({ kwp: 10, yieldPerKwp: 1000, shape: Array(12).fill(1), use: { kwhYear: 1e6 }, prices: { retailDirect: 2, exportMonthly: Array(12).fill(0) }, capex: 20000, opexPct: 0, only: ["central"] });
  assert.ok(near(r.scenarios.central.payback, 1), "got " + r.scenarios.central.payback);
  const real = economics({ ...BASE, capex: 70000 });
  const [w, c, b] = ["worst", "central", "best"].map((k) => real.scenarios[k].payback);
  assert.ok(w > c && c > b, `worst ${w}, central ${c}, best ${b}`);
  assert.ok(real.scenarios.central.upkeep > 0 && real.scenarios.central.year1Net < real.scenarios.central.value.total, "upkeep is reported and comes off the first year");
});

test("sensitivities: each shows how much one assumption matters, and none changes the others", () => {
  const args = { ...BASE, capex: 70000 };
  const s = sensitivities({ ...args, replacement: { year: 2, cost: 25000 } });   // before the system has paid back (about 3 years)
  const base = economics({ ...args, only: ["central"] }).scenarios.central.payback;
  assert.equal(s.register, base);
  assert.ok(s.exportHalf > s.register, "half the money for the surplus lengthens it");
  assert.ok(s.exportAtRetail < s.register, "the surplus credited at retail shortens it");
  assert.ok(s.noUpkeep < s.register, "no upkeep shortens it");
  assert.ok(s.withReplacement > s.register, "a battery replaced on the way lengthens it");
  assert.equal(sensitivities(args).withReplacement, undefined, "no replacement given, no line");
});

test("a saving is compared with the value the model gives, never turned into a share used at home", () => {
  const base = { cautious: 20000, generous: 25000, productionKwh: 8000, ceilingPerKwh: 5 };       // the ceiling is 8,000 x 5 = 40,000
  assert.equal(compareSaving({ ...base, claimed: 15000 }).class, "below");
  assert.equal(compareSaving({ ...base, claimed: 19999.99 }).class, "below");
  assert.equal(compareSaving({ ...base, claimed: 20000 }).class, "within", "the cautious value itself is inside");
  assert.equal(compareSaving({ ...base, claimed: 25000 }).class, "within", "so is the generous value");
  assert.equal(compareSaving({ ...base, claimed: 25000.01 }).class, "above");
  assert.equal(compareSaving({ ...base, claimed: 40000 }).class, "above", "the ceiling itself is not over it");
  assert.equal(compareSaving({ ...base, claimed: 40000.01 }).class, "ceiling");
  assert.equal(compareSaving({ ...base, claimed: 90000, ceilingPerKwh: null }).class, "above", "without a price to bound it there is no ceiling");
  assert.equal(compareSaving({ ...base, claimed: 30000, ceilingPerKwh: 2 }).class, "above", "a ceiling price below the prices the scenarios use is inconsistent and bounds nothing");
  // every figure is compared at the precision it is shown at: 40,040 is shown as 40,000, which is the ceiling, not over it
  const r100 = (v) => Math.round(v / 100) * 100;
  assert.equal(compareSaving({ ...base, claimed: 40040, round: r100 }).class, "above");
  assert.equal(compareSaving({ ...base, claimed: 40060, round: r100 }).class, "ceiling");
  assert.equal(compareSaving({ ...base, claimed: 25049, round: r100 }).class, "within", "a figure shown as the top of the range is inside it");
  // the range is the range between the scenarios, whichever way round their values come out
  const flipped = { ...base, cautious: 25000, generous: 20000 };
  assert.deepEqual([compareSaving({ ...flipped, claimed: 22000 }).class, compareSaving({ ...flipped, claimed: 19000 }).class, compareSaving({ ...flipped, claimed: 26000 }).class], ["within", "below", "above"]);
  const c = compareSaving({ ...base, claimed: 30000 });
  assert.deepEqual([c.perKwh, c.low, c.high, c.ceiling], [3.75, 20000, 25000, 40000]);
  assert.equal(Object.keys(c).some((k) => /share|implied|self/i.test(k)), false, "no inferred self-consumption anywhere in the answer");
});

test("a promised payback is placed in the range of the scenarios, with no margin made up", () => {
  assert.equal(comparePayback({ claimed: 3.9, best: 4, worst: 6 }), "faster");
  assert.equal(comparePayback({ claimed: 4, best: 4, worst: 6 }), "inside", "the best case itself is inside");
  assert.equal(comparePayback({ claimed: 6, best: 4, worst: 6 }), "inside");
  assert.equal(comparePayback({ claimed: 6.1, best: 4, worst: 6 }), "slower");
  assert.equal(comparePayback({ claimed: 30, best: 4, worst: null }), "inside", "a worst case beyond the horizon cannot make a claim slower than it");
  assert.equal(comparePayback({ claimed: 3, best: null, worst: null }), null, "no best case, no comparison");
  assert.equal(comparePayback({ claimed: null, best: 4, worst: 6 }), null);
});

test("a red verdict needs verified rules; otherwise it is lowered to a clarification", () => {
  assert.equal(moneyOutcome("problem", false), "attention");
  assert.equal(moneyOutcome("problem", true), "problem");
  assert.equal(moneyOutcome("attention", false), "attention");
  assert.equal(moneyOutcome("ok", false), "ok");
});

test("figures are rounded the same way wherever they are shown", () => {
  assert.equal(roundMoney(21362.5, "MDL"), 21400);
  assert.equal(roundMoney(21349, "MDL"), 21300);
  assert.equal(roundMoney(1234, "EUR"), 1230);
  assert.equal(roundMoney(null, "MDL"), null);
  assert.equal(roundMoney(50, "MDL"), 50, "a small sum keeps a finer step: the upkeep is not rounded to nothing");
  assert.equal(roundMoney(347, "MDL"), 350);
  assert.equal(roundMoney(1234, "MDL"), 1200);
  assert.deepEqual(roundValue({ direct: 9450, battery: 0, export: 14985, total: 24435 }, "MDL"), { direct: 9500, battery: 0, export: 15000, total: 24500 }, "the total is the sum of the rounded parts, so a table adds up");
  assert.equal(roundYears(5.26), 5.5);
  assert.equal(roundYears(5.24), 5);
  assert.equal(roundYears(null), null);
  assert.ok(near(weightedPrice([1, 3], [30, 10]), 1.5));
  assert.equal(weightedPrice([1, 2], [0, 0]), null);
});

test("property: for any roof, use, kind and prices the identities hold and a more generous scenario is never worth less", () => {
  const r = rng(20261105);
  for (let n = 0; n < 150; n++) {
    const kind = SITE_KINDS[Math.floor(r() * SITE_KINDS.length)];
    const retail = 1 + r() * 6, exp = r() * retail;
    const battery = r() < 0.5 ? { usableKwh: r() * 20, roundTrip: 0.6 + r() * 0.4 } : null;
    const a = { kwp: 1 + r() * 30, yieldPerKwp: 900 + r() * 500, shape: Array.from({ length: 12 }, () => 0.2 + r() * 2), use: r() < 0.3 ? { monthly: Array.from({ length: 12 }, () => 50 + r() * 3000) } : { kwhYear: 500 + r() * 60000 }, kind, battery, capex: 5000 + r() * 400000, prices: { retailDirect: retail, retailBattery: retail * (0.6 + r() * 0.4), exportMonthly: Array.from({ length: 12 }, () => exp * (0.8 + r() * 0.4)) } };
    const e = economics(a);
    for (const k of ["worst", "central", "best"]) assert.deepEqual(checkIdentities(e.scenarios[k].flows), [], `case ${n} ${k}`);
    const v = (k) => e.scenarios[k].value.total;
    if (!battery) assert.ok(v("worst") <= v("central") + 1e-6 && v("central") <= v("best") + 1e-6, `case ${n}: ${v("worst")} ${v("central")} ${v("best")}`);
    for (const k of ["worst", "central", "best"]) { const p = e.scenarios[k].payback; assert.ok(p === null || (p > 0 && p <= 25), "a payback is within the horizon or null"); }
  }
});

test("the calculation is deterministic and has no memory of earlier calls", () => {
  const a = economics({ ...BASE, capex: 70000, kind: "farm" });
  economics({ ...BASE, kind: "business", capex: 1 });
  const b = economics({ ...BASE, capex: 70000, kind: "farm" });
  assert.deepEqual(a, b);
  assert.throws(() => economics({ ...BASE, use: { kwhYear: 0 } }), /use/);
  assert.throws(() => economics({ ...BASE, use: { hourly: Array(HOURS).fill(0), pvHourlyPerKwp: Array(HOURS).fill(1) } }), /use/);
  assert.ok(sum(Object.values(a.scenarios).map((s) => s.value.total)) > 0);
});
