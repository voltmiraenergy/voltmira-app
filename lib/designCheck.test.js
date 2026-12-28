/**
 * lib/designCheck.test.js — whether a system is actually buildable, which is
 * exactly the kind of thing that must never silently pass on bad data.
 *
 * Run: node --test lib/designCheck.test.js
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { designCheck, designCheckRows, designCheckLead, stringInputs, T_COLD, T_STC } from "./designCheck.js";
import { DEFAULT_IDS } from "./supplierCatalog.js";
import { stringRange } from "./stringDesign.js";

// equipment from the register (engine/equipment), written as an installer's bill of materials would
const JINKO = (qty) => ({ kind: "panel", brand: "Jinko Solar", model: "JKM435N-54HL4R", spec: "435 W", qty });
const DEYE6 = (qty = 1) => ({ kind: "inverter", brand: "Deye", model: "SUN-6K-SG04LP3-EU", spec: "6 kW hybrid", qty });

test("with no BOM, checks fall back to representative gear and say so", () => {
  const d = designCheck({ bom: [], kw: 6 });
  assert.equal(d.fromBom.panel, false);
  assert.equal(d.fromBom.inverter, false);
  assert.equal(d.panel.id, DEFAULT_IDS.panel);
  assert.ok(d.dcKw > 0);
});

test("a real BOM is matched to its model in the equipment register, not the default", () => {
  const d = designCheck({ bom: [JINKO(10), DEYE6()], kw: 4 });
  assert.equal(d.fromBom.panel, true);
  assert.equal(d.fromBom.inverter, true);
  assert.equal(d.panel.id, "JKM435N-54HL4R");
  assert.equal(d.panel.voc, 39.16, "the maker's datasheet value");
  assert.equal(d.inverter.id, "SUN-6K-SG04LP3-EU");
  assert.equal(d.modules, 10, "module count must come from the BOM qty, not be re-derived from kW");
});

test("DC/AC ratio and module count are consistent with the BOM", () => {
  const d = designCheck({ bom: [JINKO(14), DEYE6()], kw: 6 }); // 14*435=6090W on 6 kW
  assert.ok(Math.abs(d.dcKw - 6.09) < 0.01, `dcKw=${d.dcKw}`);
  assert.equal(d.acKw, 6);
  assert.ok(Math.abs(d.dcac - 6.09 / 6) < 0.001);
});

test("clipping only registers past the 1.30 threshold, and grows with the ratio", () => {
  const under = designCheck({ bom: [JINKO(14), DEYE6()], kw: 6 }); // ~1.01
  assert.equal(under.clipPct, 0, `ratio ${under.dcac} must not clip`);
  const over = designCheck({ bom: [JINKO(22), DEYE6()], kw: 6 }); // ~1.6
  assert.ok(over.dcac > 1.3);
  assert.ok(over.clipPct > 0, `ratio ${over.dcac} must clip`);
});

test("cold Voc is computed at the design temperature, not STC, with the datasheet's VOLTAGE coefficient", () => {
  const d = designCheck({ bom: [JINKO(10)], kw: 4 });
  const expected = 39.16 * (1 + (-0.25 / 100) * (T_COLD - T_STC)); // Jinko's tcVoc, not its -0.29 %/°C power coefficient
  assert.ok(Math.abs(d.vocCold - expected) < 1e-9, `${d.vocCold} vs ${expected}`);
  assert.ok(d.vocCold > 39.16, "Voc must rise as temperature falls");
});

test("vWarn fires exactly when the string's cold voltage exceeds the inverter's max DC input", () => {
  // fabricate a scenario via the raw designCheck inputs rather than the
  // catalogue, since we need to guarantee the failure deterministically
  const d = designCheck({ bom: [], kw: 30, phases: 1 }); // forces a big array, default gear
  // Whatever the outcome, vWarn must be exactly (vString > maxDcV) — the
  // invariant, not a specific pass/fail, is what's being asserted.
  assert.equal(d.vWarn, d.vString > d.maxDcV);
  // and with register equipment: 22 Jinko panels on one Deye 6K is two strings of 11 (11 x 41.6 V = 458 V, inside 800 V)
  const real = designCheck({ bom: [JINKO(22), DEYE6()], kw: 9.6 });
  assert.equal(real.voltChecked, true);
  assert.equal(real.vWarn, real.vString > 800);
});

test("a line whose model is not in the register is never replaced: its voltage checks say not checked", () => {
  const d = designCheck({ bom: [{ kind: "panel", brand: "LONGi", model: "Hi-MO 6 Explorer", spec: "435 W", qty: 14 }, DEYE6()], kw: 6.09 });
  assert.equal(d.fromBom.panel, false);
  assert.equal(d.panel.voc, null, "no reference panel's Voc");
  assert.equal(d.panel.watt, 435, "the line's own rating");
  assert.equal(d.vocCold, null);
  assert.equal(d.vString, null);
  assert.equal(d.voltChecked, false);
  assert.equal(d.vWarn, false);
  assert.equal(d.stringRangeInfo, null);
  const rows = designCheckRows(d, { lang: "en" });
  const cold = rows.find((r) => /String voltage when cold/.test(r.label));
  assert.equal(cold.ok, null);
  assert.equal(cold.unchecked, true);
  assert.equal(cold.value, "not checked");
  assert.match(cold.detail, /panel is not in the equipment register/);
  assert.ok(stringInputs(d).every((r) => r.vocOk === null && r.checked === false));
  // an inverter line not in the register and without a rating: no typical inverter stands in
  const inv = designCheck({ bom: [JINKO(14), { kind: "inverter", brand: "Victron", model: "MultiPlus-II", spec: "", qty: 1 }], kw: 6.09 });
  assert.equal(inv.maxDcV, null);
  assert.equal(inv.voltChecked, false);
  assert.equal(inv.acChecked, false);
  const r0 = designCheckRows(inv, { lang: "ro" })[0];
  assert.equal(r0.value, "neverificat");
  assert.equal(r0.ok, null);
});

test("battery-vs-evening only warns when a battery is both present and undersized", () => {
  const none = designCheck({ bom: [], kw: 6, battKwh: 0, consKwh: 6000 });
  assert.equal(none.battSmall, false, "no battery must never warn");

  const tiny = designCheck({ bom: [], kw: 6, battKwh: 0.5, consKwh: 10000 });
  assert.equal(tiny.battSmall, true, "a token battery against a big household must warn");

  const ample = designCheck({ bom: [], kw: 6, battKwh: 20, consKwh: 3000 });
  assert.equal(ample.battSmall, false, "an oversized battery must never warn");
});

test("designCheck() carries the sanitized annual consumption through, for backupHours() callers", () => {
  assert.equal(designCheck({ bom: [], kw: 6, consKwh: 4800 }).consKwh, 4800);
  assert.equal(designCheck({ bom: [], kw: 6 }).consKwh, 0, "no consKwh given must default to 0, not undefined/NaN");
});

test("designCheckRows()'s battery row states real backup hours in its detail, only when computable", () => {
  const withCons = designCheck({ bom: [], kw: 6, battKwh: 10, consKwh: 4800 });
  const rowsWithCons = designCheckRows(withCons, { lang: "en", battKwh: 10 });
  const battRow = rowsWithCons.find((r) => /evening load/i.test(r.label));
  assert.ok(battRow, "the battery row must be present when battKwh > 0");
  assert.match(battRow.detail, /h of backup at average draw/, "must state the honest backup-hours figure");
  // 10 kWh / (4800/365/24 kW) ≈ 18.25h
  assert.match(battRow.detail, /~18 h/);

  const noCons = designCheck({ bom: [], kw: 6, battKwh: 10, consKwh: 0 });
  const rowsNoCons = designCheckRows(noCons, { lang: "en", battKwh: 10 });
  const battRowNoCons = rowsNoCons.find((r) => /evening load/i.test(r.label));
  assert.ok(!/backup/.test(battRowNoCons.detail), "with no consumption entered, no hours claim should be made at all");
});

test("medium-voltage flag follows the 100 kW line exactly", () => {
  assert.equal(designCheck({ bom: [], kw: 99.9 }).mvLevel, false);
  assert.equal(designCheck({ bom: [], kw: 100.1 }).mvLevel, true);
});

test("junk inputs never throw or produce NaN", () => {
  const d = designCheck({ bom: null, kw: -5, battKwh: "x", consKwh: undefined, phases: 0 });
  assert.ok(Number.isFinite(d.dcKw));
  assert.ok(Number.isFinite(d.dcac));
  assert.ok(Number.isFinite(d.vString));
  assert.doesNotThrow(() => designCheck({}));
});

// ---- stringInputs() ---------------------------------------------------
test("stringInputs: each input carries its own string's voltages, not the longest one's", () => {
  const d = designCheck({ kw: 5.85, bom: [{ kind: "panel", brand: "Phono Solar", model: "PS450M8GFH-18/VNH", spec: "450 W", qty: 13 }], market: "MD" });
  const rows = stringInputs(d);
  assert.deepEqual(rows.map((r) => r.lengths), [[7], [6]]);
  if (d.vocCold != null) {
    assert.ok(Math.abs(rows[0].vString - 7 * d.vocCold) < 1e-9);
    assert.ok(Math.abs(rows[1].vString - 6 * d.vocCold) < 1e-9);
  }
});

test("strings split evenly across the inverter's MPPT inputs, named A, B, C…", () => {
  const d = { mppt: 2, strings: 4, perString: 5, vString: 400, maxDcV: 800 };
  const rows = stringInputs(d);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.label), ["A", "B"]);
  assert.equal(rows[0].strings + rows[1].strings, 4, "no string counted twice or dropped");
});

test("fewer strings than MPPT inputs still names one input per string, not empty ones", () => {
  const d = { mppt: 2, strings: 1, perString: 8, vString: 350, maxDcV: 800 };
  const rows = stringInputs(d);
  assert.equal(rows.length, 1, "a 2-MPPT inverter with 1 string must show Input A only");
  assert.equal(rows[0].strings, 1);
});

test("an uneven split puts the remainder on the last input, never invents one", () => {
  const d = { mppt: 2, strings: 3, perString: 6, vString: 300, maxDcV: 800 };
  const rows = stringInputs(d);
  const total = rows.reduce((a, r) => a + r.strings, 0);
  assert.equal(total, 3);
  assert.ok(rows.every((r) => r.strings > 0), "no input claims zero strings");
});

test("the split always adds up to the panel count: 13 panels on two strings are 7 and 6, never 2 x 7", () => {
  const rows = stringInputs({ mppt: 2, strings: 2, perString: 7, perStringMin: 6, modules: 13, vString: 300, maxDcV: 800 });
  assert.deepEqual(rows.map((r) => r.lengths), [[7], [6]]);
  assert.equal(rows.reduce((a, r) => a + r.lengths.reduce((x, n) => x + n, 0), 0), 13);
  // through designCheck too, with a 13-panel line in the bill of materials
  const d = designCheck({ kw: 6, bom: [{ category: "panel", brand: "Generic", model: "460 W", qty: 13 }] });
  const sum = stringInputs(d).reduce((a, r) => a + r.lengths.reduce((x, n) => x + n, 0), 0);
  assert.equal(sum, d.modules);
});

test("each input's ok flag mirrors the same over-voltage condition as designCheck", () => {
  const bad = stringInputs({ mppt: 2, strings: 2, perString: 10, vString: 900, maxDcV: 800 });
  assert.ok(bad.every((r) => r.ok === false));
  const good = stringInputs({ mppt: 2, strings: 2, perString: 10, vString: 700, maxDcV: 800 });
  assert.ok(good.every((r) => r.ok === true));
});

test("more MPPT inputs than strings never produces more inputs than strings", () => {
  const rows = stringInputs({ mppt: 10, strings: 2, perString: 4, vString: 300, maxDcV: 800 });
  assert.equal(rows.length, 2, "a 10-MPPT inverter with only 2 strings must not show 10 rows");
});

// ---- wiring: designCheck() <-> stringDesign.js -----------------------------

test("with no real inverter in the BOM, stringRangeInfo/lenOk stay null — not applicable, not failed", () => {
  const d = designCheck({ bom: [], kw: 6 });
  assert.equal(d.fromBom.inverter, false);
  assert.equal(d.stringRangeInfo, null);
  assert.equal(d.lenOk, null, "must be null, not false — there's no real inverter to check against yet");
});

test("with a real BOM inverter, designCheck() reports the real string-length window", () => {
  const d = designCheck({ bom: [JINKO(14), DEYE6()], kw: 6 });
  const expected = stringRange(d.panel, d.inverter);
  assert.deepEqual(d.stringRangeInfo, expected);
  assert.equal(d.lenOk, d.perString >= expected.min && d.perString <= expected.max);
  assert.equal(d.inverter.minMpptV, 200, "the bottom of Deye's printed MPPT range");
});

test("stringInputs() reports real per-input electrical figures against the real BOM inverter, per tracker", () => {
  const d = designCheck({ bom: [JINKO(14), DEYE6()], kw: 6 });
  const rows = stringInputs(d);
  const range = stringRange(d.panel, d.inverter);
  for (const r of rows) {
    assert.ok(Math.abs(r.peakKw - (r.strings * r.modulesPerString * 435) / 1000) < 1e-9,
      "peak power per input must be strings × modules/string × panel watt");
    assert.equal(r.minMpptV, 200);
    assert.equal(r.maxInputCurrentA, 17, "the tracker's short-circuit limit from the datasheet");
    assert.ok(Math.abs(r.vmppHotActual - d.perString * range.vmppHot) < 1e-9,
      "the actual hot-Vmpp must be the CURRENT string length, not the valid range's own bound");
    assert.equal(r.vmppOk, r.vmppHotActual >= 200);
    assert.equal(r.vocOk, d.vString <= d.maxDcV);
    assert.ok(Math.abs(r.iscTotalA - 13.8 * r.strings) < 1e-9);
  }
  // Deye 10K: 34 A on the first tracker, 17 A on the second, never one figure for both
  const big = stringInputs(designCheck({ bom: [JINKO(40), { kind: "inverter", brand: "Deye", model: "SUN-10K-SG04LP3-EU", spec: "10 kW", qty: 1 }], kw: 17.4 }));
  assert.deepEqual(big.map((r) => r.maxInputCurrentA), [34, 17]);
});

test("without a real inverter, the new per-input fields degrade to null/0 rather than throw", () => {
  const d = designCheck({ bom: [], kw: 6 });
  const rows = stringInputs(d);
  assert.ok(rows.length > 0);
  for (const r of rows) {
    assert.equal(r.vmppHotActual, null, "no real inverter means no real MPPT floor to check against");
    assert.equal(r.vmppOk, null, "unknown, not a false failure");
    assert.equal(r.minMpptV, null);
    assert.equal(r.maxInputCurrentA, null);
    assert.equal(typeof r.peakKw, "number");
    assert.ok(Number.isFinite(r.peakKw) && r.peakKw > 0, "peak power is still computable off the representative panel");
    assert.equal(typeof r.vocOk, "boolean");
  }
});

test("stringInputs() on the old bare-fixture shape (no panel/inverter) never throws and zeroes the new fields", () => {
  const rows = stringInputs({ mppt: 2, strings: 2, perString: 10, vString: 700, maxDcV: 800 });
  assert.ok(rows.every((r) => r.peakKw === 0 && r.iscTotalA === 0));
  assert.ok(rows.every((r) => r.vmppHotActual === null && r.vmppOk === null));
});

test("stringInputs()'s currentOk uses the real panel/inverter Isc when designCheck found one", () => {
  const d = designCheck({ bom: [JINKO(28), DEYE6()], kw: 12 });
  const rows = stringInputs(d);
  assert.ok(rows.length > 0);
  assert.ok(rows.every((r) => typeof r.currentOk === "boolean"));
  // two Jinko strings (2 x 13.8 A) on one 17 A tracker is over the limit (the even split itself: `planned` set aside, which
  // designCheck adds when the even split overloads an input, 2026-12-20)
  const two = stringInputs({ ...d, planned: null, strings: 4, mppt: 2 });
  assert.ok(two.every((r) => r.strings === 2 && r.currentOk === false));
});

// 2026-12-20: the quote from the screenshot (45 x Phono Solar 460 W on one Sungrow SH10RT-20, a 7.5 kWh battery)
const PHONO = (qty, model = "PS460L8GF-16/QNH") => ({ kind: "panel", brand: "Phono Solar", model, spec: "460 W", qty });
const SH10 = (qty = 1) => ({ kind: "inverter", brand: "Sungrow", model: "SH10RT-20", spec: "10 kW hybrid", qty });

test("an inverter too small for its panels carries its fix: more of the same inverter, or the panels it takes", () => {
  const d = designCheck({ bom: [PHONO(45), SH10()], kw: 20.7, market: "MD" });
  assert.ok(d.clipPct > 8);
  assert.equal(d.invFix.count, 2);
  assert.ok(Math.abs(d.invFix.dcac - 20.7 / 20) < 1e-9);
  assert.equal(d.invFix.panels.count, 32, "the most panels one SH10RT-20 takes within its 15,000 Wp and the clipping limit");
  const row = designCheckRows(d, { lang: "ro" })[0];
  assert.equal(row.ok, false);
  assert.equal(row.fix, "inverter");
  // either fix leaves nothing to fix
  for (const bom of [[PHONO(45), SH10(2)], [PHONO(32), SH10()]]) {
    const f = designCheck({ bom, kw: 20.7, market: "MD" });
    assert.equal(f.invFix, null);
    assert.equal(designCheckRows(f, { lang: "ro" })[0].ok, true);
  }
});

test("a battery smaller than the estimated evening is information, never a fault", () => {
  const d = designCheck({ bom: [], kw: 6, battKwh: 7.5, consKwh: 14965 });
  assert.equal(d.battSmall, true);
  assert.equal(d.battCoverPct, 37);
  const row = designCheckRows(d, { lang: "ro", battKwh: 7.5 }).find((r) => /seară/.test(r.label));
  assert.equal(row.ok, true);
  assert.equal(row.info, true);
  assert.equal(row.warn, null);
  assert.match(row.detail, /~37%/);
});

test("no roof drawn: an even split that overloads an input gives way to strings planned per input, when every panel wires", () => {
  const d = designCheck({ bom: [PHONO(45), SH10()], kw: 20.7, market: "MD" });
  assert.ok(d.planned, "the even split put two 15.7 A strings on the 18 A input");
  const ins = stringInputs(d);
  assert.ok(ins.every((r) => r.currentOk && r.inputsOk && r.ok));
  assert.equal(ins.reduce((s, r) => s + r.lengths.reduce((a, b) => a + b, 0), 0), 45, "every panel on a string");
  assert.equal(designCheckRows(d, { lang: "en" }).find((r) => /string design/i.test(r.label)).ok, true);
  assert.ok(d.vString <= d.maxDcV, "the longest planned string checked against the cold maximum");
  // a split that already passes is kept as it is
  assert.equal(designCheck({ bom: [PHONO(45), SH10(2)], kw: 20.7, market: "MD" }).planned, undefined);
});

test("an order with inverters of different models: their powers add up, and no string is tested against the first one alone", () => {
  const panel = { kind: "panel", brand: "Jinko Solar", model: "JKM435N-54HL4R", spec: "435 W", qty: 56 };
  const deye = (model, qty = 1, spec = "") => ({ kind: "inverter", brand: "Deye", model, spec, qty });
  const d = designCheck({ kw: 24.36, market: "MD", bom: [panel, deye("SUN-12K-SG04LP3-EU"), deye("SUN-10K-SG04LP3-EU")] });
  assert.equal(d.acKw, 22);
  assert.equal(d.nInv, 2);
  assert.ok(Math.abs(d.dcac - 24.36 / 22) < 1e-9);
  assert.deepEqual([d.inverter, d.stringRangeInfo, d.voltChecked, d.invFix, d.unmatched.inverter], [null, null, false, null, null]);
  for (const lang of ["ro", "en", "ru"]) {
    const rows = designCheckRows(d, { lang });
    assert.equal(rows[0].ok, true, "24 kWp on 22 kW: on 12 kW it was a false warning");
    assert.equal(rows[1].unchecked, true);
    assert.ok(rows.every((x) => !x.warn), rows.map((x) => x.warn).join(" | "));
    assert.match(designCheckLead(d, lang), /1 × Deye SUN-12K-SG04LP3-EU, 1 × Deye SUN-10K-SG04LP3-EU/);
  }
  // more of the same model is not a mix: it only adds to it, on one line or on two
  const two = designCheck({ kw: 24.36, market: "MD", bom: [panel, deye("SUN-12K-SG04LP3-EU"), deye("SUN-12K-SG04LP3-EU")] });
  const line = designCheck({ kw: 24.36, market: "MD", bom: [panel, deye("SUN-12K-SG04LP3-EU", 2)] });
  assert.equal(two.mixed, null);
  assert.deepEqual([two.acKw, two.nInv, two.strings, two.vString], [line.acKw, line.nInv, line.strings, line.vString]);
  // one the register does not hold counts with the power its line states; with none stated the ratio is not worked out
  assert.equal(designCheck({ kw: 24.36, bom: [panel, deye("SUN-12K-SG04LP3-EU"), { kind: "inverter", brand: "Altul", model: "X-50", spec: "50 kW", qty: 1 }] }).acKw, 62);
  const blank = designCheck({ kw: 24.36, bom: [panel, deye("SUN-12K-SG04LP3-EU"), { kind: "inverter", brand: "Altul", model: "X-50", spec: "", qty: 1 }] });
  assert.equal(blank.acChecked, false);
  assert.equal(designCheckRows(blank, { lang: "ro" })[0].unchecked, true);
});

test("close register models are named with the pick wording when the card shows them as buttons", () => {
  const d = designCheck({ bom: [PHONO(45, "PS460L8-16/QMH"), SH10()], kw: 20.7, market: "MD" });
  assert.equal(d.match.panel.status, "candidates");
  assert.match(designCheckLead(d, "ro", { pick: true }), /alege-l mai jos/);
  assert.match(designCheckLead(d, "ro"), /scrie modelul exact/);
});
