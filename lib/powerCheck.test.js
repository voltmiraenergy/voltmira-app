import { test } from "node:test";
import assert from "node:assert/strict";
import { plantPowerCheck, quotePowerCheck } from "./powerCheck.js";
import { normalizePlant } from "./plantFinance.js";
import { autoPlot } from "./plantLayout.js";
import { preflight } from "./preflight.js";
import { checkText } from "./preflightText.js";

const base = { id: "a", name: "P", lat: 46.52, lon: 29.9, solar: { mwp: 5, acMw: 4, tiltDeg: 25 } };
const plant = (x = {}) => normalizePlant({ ...base, ...x });
const ids = (c) => c.issues.map((x) => x.id);
const drawn = (x = {}) => { const pl = plant(x); return { ...base, ...x, layout: autoPlot(pl) }; };

test("figures, drawing and approval that state one power raise nothing", () => {
  const c = plantPowerCheck(normalizePlant(drawn({ exportMw: 4 })));
  assert.deepEqual(ids(c), []);
  assert.deepEqual(c.missing, []);
  assert.deepEqual(c.rows.map((r) => r.id), ["figures", "drawing", "approval"]);
});

test("panels above the inverters' power are normal: the approval is set against the inverters", () => {
  assert.deepEqual(ids(plantPowerCheck(plant({ exportMw: 4 }))), []);
  assert.deepEqual(ids(plantPowerCheck(plant({ exportMw: 3.2 }))), ["over"]);
  assert.deepEqual(ids(plantPowerCheck(plant({ exportMw: 3.95 }))), []);      // rounding
  assert.deepEqual(ids(plantPowerCheck(plant({ exportMw: 10 }))), ["under"]);
});

test("wind counts with the inverters in what the plant can send", () => {
  const wind = { mw: 20, turbines: 4, hubM: 120 };
  const c = plantPowerCheck(plant({ wind, exportMw: 20 }));
  assert.equal(c.rows[0].ac, 24);
  assert.deepEqual(ids(c), ["over"]);
});

test("a drawing made for other figures is caught after the figures change", () => {
  const raw = drawn({ exportMw: 4 });
  const c = plantPowerCheck(normalizePlant({ ...raw, solar: { ...raw.solar, mwp: 9 } }));
  assert.ok(ids(c).includes("draw_pv"));
});

test("an approval marked done without its power is said; one not there yet is only missing", () => {
  assert.deepEqual(ids(plantPowerCheck(plant({ permits: { grid: { steps: { approval: { status: "done" } } } } }))), ["no_mw"]);
  assert.deepEqual(ids(plantPowerCheck(plant({ permits: { grid: { status: "done" } } }))), ["no_mw"]);
  const c = plantPowerCheck(plant({ permits: { grid: { steps: { request: { status: "done" } } } } }));
  assert.deepEqual(ids(c), []);
  assert.deepEqual(c.missing, ["drawing", "approval"]);
});

test("without the inverters' power nothing is compared with the approval, and that is said", () => {
  const c = plantPowerCheck(plant({ solar: { mwp: 5 }, exportMw: 2 }));
  assert.deepEqual(ids(c), []);
  assert.ok(c.missing.includes("inverters"));
});

test("the bank pack's checks carry the approval's findings, in every language", () => {
  const got = preflight({ plant: { ...base, exportMw: 3 } }).filter((x) => x.id.startsWith("atr_"));
  assert.deepEqual(got.map((x) => x.id), ["atr_over"]);
  for (const l of ["en", "ro", "ru", "uk"]) {
    assert.match(checkText(got[0], l), /4.*3/);
    for (const id of ["atr_under", "atr_no_mw"]) assert.ok(!/pf_|\{/.test(checkText({ id, a: 1, b: 2 }, l)));
  }
});

const BOM = [{ kind: "panel", brand: "Jinko", model: "450 W", qty: 22 }, { kind: "inverter", brand: "Huawei", model: "SUN2000-10KTL-M1", qty: 1 }];

test("a quote: the roof drawing and the approval against the offer", () => {
  const ok = quotePowerCheck({ kw: 9.9, bom: BOM, sides: [{ count: 12 }, { count: 10 }], approvedKw: 10 });
  assert.deepEqual([ids(ok), ok.missing], [[], []]);
  const bad = quotePowerCheck({ kw: 9.9, bom: BOM, sides: [{ count: 18 }], approvedKw: 8 });
  assert.deepEqual(ids(bad), ["roof", "q_over"]);
  assert.deepEqual(ids(quotePowerCheck({ kw: 9.9, bom: BOM, approvedKw: 30 })), ["q_under"]);
});

test("a quote that cannot be compared says what is missing instead of agreeing", () => {
  const c = quotePowerCheck({ kw: 9.9, bom: [], sides: [{ count: 22 }], approvedKw: 8 });
  assert.deepEqual(ids(c), []);
  assert.deepEqual(c.missing, ["panels", "inverters"]);
  assert.deepEqual(quotePowerCheck({ kw: 0 }).rows, []);
});
