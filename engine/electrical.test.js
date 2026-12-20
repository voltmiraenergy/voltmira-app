import { test } from "node:test";
import assert from "node:assert/strict";
import { stringVoltage, tempAtVoltage, screenStrings, PARAM, T_STC, LADDER_COLD, LADDER_HOT } from "./electrical.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
// an invented 550 W-class module and an invented 6 kW hybrid inverter: the numbers are the test's own, not any maker's
const MODULE = { voc: 49.5, vmp: 41.5, isc: 13.9, imp: 13.25, pmax: 550, tcVocPct: -0.27, tcVmpPct: -0.34, tcPmaxPct: -0.35, noct: 44, maxSystemV: 1500 };
const INVERTER = { maxDcV: 600, mpptMinV: 125, mpptMaxV: 550, maxInputA: 16, maxIscA: 20, maxDcKw: 9.6, acKw: 6 };
const LAYOUT = { modulesPerString: 6, stringsPerMppt: 1, mpptsUsed: 2 };
const run = (o = {}) => screenStrings({ module: MODULE, inverter: INVERTER, layout: LAYOUT, ...o });
const get = (r, id) => r.checks.find((c) => c.id === id);

test("a string's voltage follows the temperature, and the margin temperature is where it meets the limit", () => {
  // 10 modules of 49.5 V at -10 C: 1 + 0.0027 x 35 = 1.0945
  assert.ok(near(stringVoltage({ n: 10, vStc: 49.5, tcPct: -0.27, tempC: -10 }), 495 * 1.0945));
  assert.ok(near(stringVoltage({ n: 10, vStc: 49.5, tcPct: -0.27, tempC: T_STC }), 495), "at 25 C it is the datasheet value");
  for (const [n, v, c, limit] of [[10, 49.5, -0.27, 1000], [12, 49.5, -0.27, 600], [6, 41.5, -0.34, 125], [20, 40, -0.3, 900]]) {
    const t = tempAtVoltage({ n, vStc: v, tcPct: c, limitV: limit });
    assert.ok(near(stringVoltage({ n, vStc: v, tcPct: c, tempC: t }), limit, 1e-9), "the string is exactly at the limit at its margin temperature");
  }
  // 12 x 49.5 = 594 V against 600 V: the limit is reached 3.74 K below 25 C
  assert.ok(near(tempAtVoltage({ n: 12, vStc: 49.5, tcPct: -0.27, limitV: 600 }), 21.2589, 1e-4));
});

test("a sound layout, worked by hand: every check is ok once the person's design temperatures are given", () => {
  const r = run({ design: { coldC: -10, hotCellC: 70 } });
  assert.deepEqual(r.layout, { modulesPerString: 6, stringsPerMppt: 1, mpptsUsed: 2, strings: 2, modules: 12 });
  assert.deepEqual(r.checks.map((c) => c.id), ["voc_cold", "vmp_hot", "vmp_cold", "isc", "imp", "dc_power"]);
  assert.deepEqual(r.checks.map((c) => c.result), ["ok", "ok", "ok", "ok", "ok", "ok"]);
  const voc = get(r, "voc_cold").values;
  assert.equal(voc.stringVocStc, 297);
  assert.equal(voc.limitV, 600);
  assert.equal(voc.limitingName, "inverter");
  assert.equal(voc.atDesign.volts, 325.1, "6 x 49.5 x 1.0945");
  assert.equal(voc.atDesign.marginV, 274.9);
  const hot = get(r, "vmp_hot").values;
  assert.equal(hot.atDesign.volts, 210.9, "6 x 41.5 x (1 - 0.0034 x 45)");
  assert.ok(hot.marginTempC > 150 && hot.marginTempC < 190, "the limit is far above any cell temperature: " + hot.marginTempC);
  const isc = get(r, "isc").values;
  assert.deepEqual([isc.totalA, isc.limitA, isc.headroomPct], [13.9, 20, 30.5]);
  const imp = get(r, "imp").values;
  assert.deepEqual([imp.totalA, imp.limitA, imp.headroomPct], [13.25, 16, 17.2]);
  const dc = get(r, "dc_power").values;
  assert.deepEqual([dc.modules, dc.arrayKw, dc.limitKw, dc.dcAc], [12, 6.6, 9.6, 1.1]);
});

test("without a design temperature no verdict is made up: the margin and the ladder are shown, and the outcome is attention", () => {
  const r = run();
  const voc = get(r, "voc_cold");
  assert.equal(voc.result, "attention");
  assert.equal(voc.values.designGiven, false);
  assert.equal(voc.values.atDesign, null);
  assert.deepEqual(voc.values.ladder.map((l) => l.tempC), LADDER_COLD);
  assert.ok(voc.values.ladder.every((l) => l.over === false), "this layout is far from the limit on every rung");
  assert.equal(get(r, "vmp_hot").result, "attention");
  assert.deepEqual(get(r, "vmp_hot").values.ladder.map((l) => l.tempC), LADDER_HOT);
  assert.equal(get(r, "vmp_cold").result, "attention");
  // the checks that need no temperature still give an answer
  assert.equal(get(r, "isc").result, "ok");
  assert.equal(get(r, "dc_power").result, "ok");
  // the site's recorded extremes are carried as context, and do not turn the outcome into a verdict
  const withContext = run({ context: { coldMinC: -25, hotMaxC: 38 } });
  assert.deepEqual(get(withContext, "voc_cold").values.context, { coldMinC: -25 });
  assert.equal(get(withContext, "voc_cold").result, "attention");
});

test("a string that is too long is a problem at the person's design temperature, and the margin says how close it is", () => {
  const long = run({ layout: { modulesPerString: 12, stringsPerMppt: 1, mpptsUsed: 1 }, design: { coldC: -10 } });
  const voc = get(long, "voc_cold");
  assert.equal(voc.result, "problem");
  assert.equal(voc.values.stringVocStc, 594);
  assert.equal(voc.values.marginTempC, 21.3, "it is over the limit below 21.3 C");
  assert.ok(voc.values.atDesign.volts > 600 && voc.values.atDesign.marginV < 0);
  // just inside the limit is attention: 11 x 49.5 = 544.5 V; at -10 C 596 V (544.5 x 1.0945), within 3 % of 600
  const near600 = run({ layout: { modulesPerString: 11, stringsPerMppt: 1, mpptsUsed: 1 }, design: { coldC: -10 } });
  assert.equal(get(near600, "voc_cold").result, "attention");
  assert.equal(get(near600, "voc_cold").values.atDesign.volts, 596);
  // the module's own system voltage can be the lower limit
  const modLimit = run({ module: { ...MODULE, maxSystemV: 500 }, design: { coldC: -10 } });
  assert.equal(get(modLimit, "voc_cold").values.limitingName, "module");
  assert.equal(get(modLimit, "voc_cold").values.limitV, 500);
  assert.equal(get(modLimit, "voc_cold").result, "ok", "6 modules reach 325 V at -10 C, well under 500 V");
  const modLimitLong = run({ module: { ...MODULE, maxSystemV: 500 }, layout: { modulesPerString: 10, stringsPerMppt: 1, mpptsUsed: 1 }, design: { coldC: -10 } });
  assert.equal(get(modLimitLong, "voc_cold").result, "problem", "10 modules reach 541.8 V at -10 C: over the module's 500 V even though the inverter would take 600 V");
  assert.equal(get(modLimitLong, "voc_cold").values.limitingName, "module");
});

test("a low string voltage when hot, and a high one when cold, are production limits", () => {
  const short = run({ inverter: { ...INVERTER, mpptMinV: 230 }, design: { coldC: -10, hotCellC: 70 } });
  const hot = get(short, "vmp_hot");
  assert.equal(hot.result, "problem", "210.9 V is below a 230 V window");
  assert.ok(hot.values.atDesign.marginV < 0);
  const high = run({ inverter: { ...INVERTER, mpptMaxV: 270 }, design: { coldC: -10, hotCellC: 70 } });
  assert.equal(get(high, "vmp_cold").result, "attention", "278.6 V is above a 270 V window: the inverter works off the top of it, which is a production limit");
});

test("currents: the strings on one input against the short-circuit and operating limits", () => {
  const two = run({ layout: { modulesPerString: 6, stringsPerMppt: 2, mpptsUsed: 1 } });
  assert.equal(get(two, "isc").result, "problem", "2 x 13.9 = 27.8 A against 20 A");
  // over the operating maximum the inverter limits the current (power is lost, nothing is damaged): a question, not a red finding
  assert.equal(get(two, "imp").result, "attention", "2 x 13.25 = 26.5 A against 16 A");
  const close = run({ module: { ...MODULE, isc: 19.5 } });
  assert.equal(get(close, "isc").result, "attention", "19.5 A is within 5 % of 20 A");
});

test("power: more array than the inverter accepts is attention; the DC to AC ratio is a stated fact", () => {
  const big = run({ layout: { modulesPerString: 6, stringsPerMppt: 2, mpptsUsed: 2 } });
  const dc = get(big, "dc_power");
  assert.equal(dc.result, "attention");
  assert.deepEqual([dc.values.modules, dc.values.arrayKw, dc.values.ratioToLimit], [24, 13.2, 1.38]);
  assert.equal(get(run({ inverter: { ...INVERTER, acKw: undefined } }), "dc_power").values.dcAc, null, "no AC power given: no ratio");
});

test("a missing parameter makes its check incomplete and names it; nothing is filled in", () => {
  const none = screenStrings({});
  assert.ok(none.checks.every((c) => c.result === "incomplete"));
  assert.deepEqual(get(none, "voc_cold").missing, ["module.voc", "module.tcVocPct", "layout.modulesPerString", "inverter.maxDcV"]);
  const noVmpCoef = run({ module: { ...MODULE, tcVmpPct: undefined }, design: { hotCellC: 70 } });
  const hot = get(noVmpCoef, "vmp_hot");
  assert.equal(hot.result, "incomplete");
  assert.deepEqual(hot.missing, ["module.tcVmpPct"]);
  assert.ok(Array.isArray(hot.values.indicativeMarginTempC) && hot.values.indicativeMarginTempC.length === 2, "the Voc and Pmax coefficients give an indicative spread, never a verdict");
  assert.equal(get(noVmpCoef, "voc_cold").result, "attention", "the other checks are unaffected");
  // a coefficient with the wrong sign is a missing minus, so it is refused rather than used
  const wrongSign = run({ module: { ...MODULE, tcVocPct: 0.27 } });
  assert.equal(get(wrongSign, "voc_cold").result, "incomplete");
  assert.deepEqual(get(wrongSign, "voc_cold").missing, ["module.tcVocPct"]);
  // zero, blank, text and negative sizes are not values
  const junk = run({ module: { ...MODULE, voc: 0, isc: "", imp: "abc", pmax: -5 } });
  assert.deepEqual([get(junk, "voc_cold").result, get(junk, "isc").result, get(junk, "imp").result, get(junk, "dc_power").result], ["incomplete", "incomplete", "incomplete", "incomplete"]);
  // a layout that is not whole numbers
  const odd = run({ layout: { modulesPerString: 6.5, stringsPerMppt: 1, mpptsUsed: 2 } });
  assert.deepEqual(get(odd, "voc_cold").missing, ["layout.modulesPerString"]);
  // every name a check can list is one of the public parameter names
  const names = new Set(Object.values(PARAM));
  for (const c of [...none.checks, ...junk.checks, ...odd.checks]) for (const m of c.missing) assert.ok(names.has(m), m);
});

test("no check ever invents a value: the same inputs always give the same answer, and a design temperature changes only the verdict, not the margin", () => {
  const a = run({ design: { coldC: -10 } }), b = run({ design: { coldC: -25 } }), c = run();
  assert.equal(get(a, "voc_cold").values.marginTempC, get(b, "voc_cold").values.marginTempC);
  assert.equal(get(a, "voc_cold").values.marginTempC, get(c, "voc_cold").values.marginTempC);
  assert.deepEqual(run({ design: { coldC: -10 } }), a);
  assert.equal(get(run({ design: { coldC: 999 } }), "voc_cold").values.designGiven, false, "an impossible temperature is not a design temperature");
});
