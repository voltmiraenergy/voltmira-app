import { test } from "node:test";
import assert from "node:assert/strict";
import {
  tcToPct, hotCellTemp, acCurrent, assignStrings, screenStrings, feasibleLayouts, CLIMATE_MARGIN_K, ELEC_VERSION,
} from "./electrical.js";
import { byId, value } from "./equipment/index.js";

// real register values (engine/equipment): Jinko JKM435N-54HL4R, Deye SUN-6K/10K-SG04LP3-EU, Fronius Symo GEN24 10.0 Plus
const J = byId("JKM435N-54HL4R");
const JINKO = { voc: value(J, "voc"), vmp: value(J, "vmp"), isc: value(J, "isc"), imp: value(J, "imp"), pmax: value(J, "pmax"), tcVocPct: value(J, "tcVoc"), tcVmpPct: value(J, "tcPmax"), noct: value(J, "noct") };
const inv = (id) => {
  const e = byId(id);
  return {
    maxDcV: value(e, "maxDcV"), mpptMinV: value(e, "mpptMinV"), mpptMaxV: value(e, "mpptMaxV"), acKw: value(e, "acW") / 1000,
    trackers: e.mppts.map((t) => ({ maxInputA: t.maxInputA.value, maxIscA: t.maxIscA.value, strings: t.strings })),
  };
};
const DEYE6 = inv("SUN-6K-SG04LP3-EU"), DEYE10 = inv("SUN-10K-SG04LP3-EU"), FRONIUS = inv("Symo GEN24 10.0 Plus");
const get = (r, id) => r.checks.find((c) => c.id === id);

test("the version moved with these rules", () => {
  assert.equal(ELEC_VERSION, "2026-12-12.1");
});

test("temperature coefficients: %/K and %/C are the same, mV/K and V/K use the module's own Voc, a positive one is refused", () => {
  assert.equal(tcToPct(-0.25, "%/°C"), -0.25);
  assert.equal(tcToPct(-0.25, "%/K"), -0.25);
  // -120 mV/K on a 49.5 V module: -0.12 / 49.5 x 100 = -0.2424 %/K
  assert.equal(tcToPct(-120, "mV/K", 49.5), -0.2424);
  assert.equal(tcToPct(-120, "mV/°C", 49.5), -0.2424);
  assert.equal(tcToPct(-0.12, "V/K", 49.5), -0.2424);
  assert.equal(tcToPct(-120, "mV/K", null), null, "mV/K needs the module's Voc; no typical one is used");
  assert.equal(tcToPct(0.25, "%/K"), null, "a positive voltage coefficient is a missing minus sign, not a value");
  assert.equal(tcToPct(-0.05, "mA/K", 49.5), null, "a current coefficient is not a voltage one");
  assert.equal(tcToPct("", "%/K"), null);
});

test("the hot cell temperature is modelled from the hottest recorded air and the module's NOCT, at full sun", () => {
  // 35 + (45 - 20) x 1000 / 800 = 66.25
  assert.equal(hotCellTemp({ ambientC: 35, noctC: 45 }), 66.3);
  assert.equal(hotCellTemp({ ambientC: 35, noctC: null }), null);
  assert.equal(hotCellTemp({ ambientC: null, noctC: 45 }), null);
});

test("the AC current: power over 230 V on one phase, over sqrt(3) x 400 V on three", () => {
  assert.equal(acCurrent({ acKw: 6, phases: 3 }), 8.7, "Deye prints 8.7 A at 230/400 V");
  assert.equal(acCurrent({ acKw: 6, phases: 1 }), 26.1, "Deye prints 26.1 A at 230 V");
  assert.equal(acCurrent({ acKw: 6, phases: 2 }), null);
});

test("strings are spread over the trackers the way that leaves most headroom, and never past a tracker's connectors", () => {
  // Deye 10K: tracker 1 takes 2 strings (26 A / 34 A), tracker 2 one (13 A / 17 A)
  const three = assignStrings({ trackers: DEYE10.trackers, strings: 3, iscA: JINKO.isc, impA: JINKO.imp });
  assert.deepEqual(three.split, [2, 1]);
  assert.equal(three.overConnectors, false);
  // Fronius: two strings go one per tracker, not both on tracker 1
  assert.deepEqual(assignStrings({ trackers: FRONIUS.trackers, strings: 2, iscA: JINKO.isc, impA: JINKO.imp }).split, [1, 1]);
  // two strings on one tracker when the offer says one input is used
  assert.deepEqual(assignStrings({ trackers: FRONIUS.trackers, strings: 2, used: 1, iscA: JINKO.isc, impA: JINKO.imp }).split, [2, 0]);
  // four strings on three connectors: set aside, and said
  const four = assignStrings({ trackers: DEYE10.trackers, strings: 4, iscA: JINKO.isc, impA: JINKO.imp });
  assert.equal(four.overConnectors, true);
  assert.equal(assignStrings({ trackers: [], strings: 2 }), null);
});

test("per-tracker currents: each tracker against its own limit, never the sum; over the operating maximum is a question", () => {
  const r = screenStrings({ module: JINKO, inverter: DEYE10, layout: { modulesPerString: 10, strings: 3, mpptsUsed: 2 } });
  const isc = get(r, "isc").values;
  assert.deepEqual(isc.perTracker.map((x) => [x.input, x.strings, x.totalA, x.limitA]), [[1, 2, 27.6, 34], [2, 1, 13.8, 17]]);
  assert.equal(get(r, "isc").result, "ok");
  // 13.35 A per string against 13 A (and 26.7 A against 26 A): the inverter limits the current there
  assert.equal(get(r, "imp").result, "attention");
  assert.ok(get(r, "imp").values.perTracker.every((x) => x.totalA > x.limitA));
  // two strings on one 17 A tracker (the offer says one input is used): 27.6 A, over that tracker's short-circuit limit, a red finding;
  // the 34 A of both trackers together is never the limit. That tracker also has one connector: said beside it
  const one = screenStrings({ module: JINKO, inverter: DEYE6, layout: { modulesPerString: 10, strings: 2, mpptsUsed: 1 } });
  assert.equal(get(one, "isc").result, "problem");
  assert.equal(get(one, "isc").values.overConnectors, true);
  assert.equal(get(one, "isc").values.totalA, 27.6);
  // with the trackers, the number of strings is asked for by its own name
  const none = screenStrings({ module: JINKO, inverter: DEYE6, layout: { modulesPerString: 10 } });
  assert.deepEqual(get(none, "isc").missing, ["layout.strings"]);
  assert.deepEqual(get(none, "dc_power").missing, ["layout.strings", "inverter.maxDcKw"]);
});

test("recorded temperatures: over the limit at the recorded cold is red, within the margin a question, beyond it ok", () => {
  const run = (n, coldC) => get(screenStrings({ module: JINKO, inverter: DEYE6, layout: { modulesPerString: n, strings: 1, mpptsUsed: 1 }, climate: { coldC } }), "voc_cold");
  // at -20 C a Jinko 435 gives 39.16 x (1 + 0.0025 x 45) = 43.566 V; 19 of them 827.7 V, over Deye's 800 V
  const over = run(19, -20);
  assert.equal(over.result, "problem");
  assert.equal(over.values.tempSource, "recorded");
  assert.equal(over.values.atDesign.volts, 827.7);
  // 18 of them reach 800 V at -25.4 C: within 10 K of -20 C, so a question
  const close = run(18, -20);
  assert.equal(close.result, "attention");
  assert.equal(close.values.climateMarginK, CLIMATE_MARGIN_K);
  // 16 reach 800 V far below -30 C: ok
  assert.equal(run(16, -20).result, "ok");
  // the installer's design temperature, when given, governs, and the recorded one is not used
  const inst = screenStrings({ module: JINKO, inverter: DEYE6, layout: { modulesPerString: 18, strings: 1, mpptsUsed: 1 }, design: { coldC: -15 }, climate: { coldC: -20 } });
  assert.equal(get(inst, "voc_cold").values.tempSource, "installer");
  assert.equal(get(inst, "voc_cold").values.atDesign.tempC, -15);
});

test("a modelled hot cell temperature can ask a question, never make a red finding", () => {
  // 6 x 32.59 V at 66 C with -0.29 %/K: 172.3 V, under Deye's 200 V
  const r = screenStrings({ module: JINKO, inverter: DEYE6, layout: { modulesPerString: 6, strings: 1, mpptsUsed: 1 }, climate: { coldC: -20, hotCellC: 66 } });
  assert.equal(get(r, "vmp_hot").result, "attention");
  assert.equal(get(r, "vmp_hot").values.tempSource, "recorded");
  // with the installer's own hot temperature the old rule stands: below the window is red
  const inst = screenStrings({ module: JINKO, inverter: DEYE6, layout: { modulesPerString: 6, strings: 1, mpptsUsed: 1 }, design: { hotCellC: 66 } });
  assert.equal(get(inst, "vmp_hot").result, "problem");
});

test("layout search: which wirings of the offer's panels pass the screening, simplest first; none is said plainly", () => {
  const r = feasibleLayouts({ module: JINKO, inverter: DEYE10, panels: 20, coldC: -20, hotCellC: 66 });
  assert.equal(r.status, "found");
  // strings of 8 to 17 panels pass at -30 C (800 V) and 66 C (206 V), and stay under 650 V at 25 C
  assert.deepEqual([r.lengths[0], r.lengths.at(-1)], [8, 17]);
  assert.deepEqual(r.layouts[0], [{ input: 1, n: 10, strings: 2 }]);
  assert.ok(r.count > 1);
  // the 6 kW Deye's two inputs are alike, so one string of 12 on input 2 is the same wiring as on input 1 and is not offered again;
  // the 10 kW one's inputs differ (2 strings and 34 A against 1 string and 17 A), so 8 + 12 and 12 + 8 are both real choices
  const six = feasibleLayouts({ module: JINKO, inverter: DEYE6, panels: 12, coldC: -12, hotCellC: 60, maxExamples: 99 });
  assert.deepEqual(six.layouts, [[{ input: 1, n: 12, strings: 1 }]]);
  assert.equal(six.count, 1);
  const ten = feasibleLayouts({ module: JINKO, inverter: DEYE10, panels: 20, coldC: -20, hotCellC: 66, maxExamples: 99 });
  const has = (a, b) => ten.layouts.some((l) => l.length === 2 && l[0].n === a && l[1].n === b);
  assert.ok(has(8, 12) && has(12, 8));
  // six panels can never reach the bottom of the MPPT window on a hot day
  const few = feasibleLayouts({ module: JINKO, inverter: DEYE6, panels: 6, coldC: -20, hotCellC: 66 });
  assert.equal(few.status, "none");
  // without the temperatures nothing is searched
  const nt = feasibleLayouts({ module: JINKO, inverter: DEYE6, panels: 12 });
  assert.equal(nt.status, "incomplete");
  assert.deepEqual(nt.missing, ["design.coldC", "design.hotCellC"]);
});
