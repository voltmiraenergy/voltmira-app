import { test } from "node:test";
import assert from "node:assert/strict";
import { roofStrings, cableRuns, routeLengthM } from "./roofStrings.js";
import { fitSidesFor, limitPanels, skipPanels, cleanSkip, unproject } from "./roofLayout.js";
import { stringRange } from "./stringDesign.js";
import { findPanel, INVERTERS } from "./supplierCatalog.js";

const LAT = 47.02, LON = 28.83;
const ll = (xy) => unproject(xy, LAT, LON);
const DIMS = { w: 1909, h: 1134 };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const PANEL = findPanel("longi-hi-mo6-435");
const DEYE = INVERTERS.find((i) => i.id === "deye-sun6k-sg04lp3");
const mid = (ring) => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];

// n panels on one side facing `az`: the fit trimmed to n, as the designer places them
function side(id, n, az = 0, x0 = 0) {
  const design = { planes: [{ id, polygon: ll(rect(x0, 0, x0 + 14, 9)), tiltDeg: 30, azimuthDeg: az, roofType: "tile" }] };
  return limitPanels(fitSidesFor(design, DIMS), n)[0];
}

test("the window for this pair in Moldova: 6 to 17 panels a string (cold Voc at -25 C, hot Vmp at 71 C)", () => {
  const r = stringRange(PANEL, DEYE, "MD");
  assert.equal(r.min, 6);
  assert.equal(r.max, 17);
});

test("20 panels on one side and two trackers: two strings of 10, one on each tracker", () => {
  const s = roofStrings([side("a", 20)], { panel: PANEL, inverter: DEYE, market: "MD" });
  assert.equal(s.error, undefined);
  assert.deepEqual(s.strings.map((x) => [x.mppt, x.n]), [["A", 10], ["B", 10]]);
  assert.equal(s.leftover.length, 0);
  for (const m of s.mppts) { assert.equal(m.ok, true); assert.ok(m.vocCold <= 800); assert.ok(m.vmpHot >= 150); }
});

test("13 panels: one string of 13 rather than two uneven ones", () => {
  const s = roofStrings([side("a", 13)], { panel: PANEL, inverter: DEYE, market: "MD" });
  assert.deepEqual(s.strings.map((x) => [x.mppt, x.n]), [["A", 13]]);
});

test("east and west sides each get their own tracker; a third facing shares one and is flagged", () => {
  const s = roofStrings([side("e", 8, -90), side("w", 8, 90, 20)], { panel: PANEL, inverter: DEYE, market: "MD" });
  assert.equal(s.mppts.length, 2);
  assert.ok(s.mppts.every((m) => m.sides.length === 1 && !m.mixed));
  const three = roofStrings([side("e", 8, -90), side("w", 8, 90, 20), side("s", 8, 0, 40)], { panel: PANEL, inverter: DEYE, market: "MD" });
  assert.ok(three.mppts.some((m) => m.mixed && m.sides.length === 2));
});

test("too few panels for any string are left over and said to be", () => {
  const s = roofStrings([side("a", 4)], { panel: PANEL, inverter: DEYE, market: "MD" });
  assert.equal(s.strings.length, 0);
  assert.equal(s.leftover.length, 4);
});

test("more panels than two single strings can take: parallel strings where the current allows, never past it", () => {
  // the Deye's 16 A per tracker takes one 13.9 A string: 40 panels leave 6 over (two strings of 17)
  const one = roofStrings([side("a", 40)], { panel: PANEL, inverter: DEYE, market: "MD" });
  assert.equal(one.leftover.length, 6);
  assert.ok(one.mppts.every((m) => m.strings === 1 && m.ok));
  // a tracker that takes 30 A carries two in parallel: all 40 wired
  const big = { ...DEYE, maxInputCurrentA: 30 };
  const two = roofStrings([side("a", 40)], { panel: PANEL, inverter: big, market: "MD" });
  assert.equal(two.leftover.length, 0);
  assert.ok(two.mppts.every((m) => m.ok && m.isc <= 30));
  for (const m of two.mppts) assert.ok(m.numbers.every((no) => two.strings.find((x) => x.no === no).n === m.perString));
});

test("per-tracker limits from the register are respected tracker by tracker", () => {
  const reg = { ...DEYE, trackers: [{ maxIscA: 34, strings: 2 }, { maxIscA: 17, strings: 1 }] };
  const s = roofStrings([side("a", 40)], { panel: PANEL, inverter: reg, market: "MD" });
  const a = s.mppts.find((m) => m.label === "A"), b = s.mppts.find((m) => m.label === "B");
  assert.ok(a.strings <= 2 && b.strings <= 1);
  assert.ok(a.isc <= 34 && b.isc <= 17);
});

test("a string is a block of neighbouring panels: the first row left to right, the next one back", () => {
  const f = side("a", 20);
  const s = roofStrings([f], { panel: PANEL, inverter: DEYE, market: "MD" });
  const first = s.strings[0].panels.map((p) => p.i);
  const row0 = f.rows[0].count, take = Math.min(row0, first.length);
  assert.deepEqual(first.slice(0, take), Array.from({ length: take }, (_, k) => k));
  if (first.length > row0) assert.equal(first[row0], row0 + f.rows[1].count - 1);
  // the second string carries on where the first stopped
  const all = s.strings.flatMap((x) => x.panels.map((p) => p.i));
  assert.equal(new Set(all).size, all.length);
  // neighbours in a string are never far apart: the next panel, or the next row (a row cut short at the quote's count turns
  // early, a diagonal of about two panels and a row)
  for (const st of s.strings) for (let k = 1; k < st.panels.length; k++) {
    const a = mid(f.panels[st.panels[k - 1].i]), b = mid(f.panels[st.panels[k].i]);
    const d = Math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * Math.cos(LAT * Math.PI / 180));
    assert.ok(d < 3.5, `step ${d.toFixed(2)} m`);
  }
});

test("no inverter, no panel data, or a pair that cannot be strung: said, not guessed", () => {
  assert.equal(roofStrings([side("a", 10)], { panel: PANEL }).error, "no_inverter");
  assert.equal(roofStrings([side("a", 10)], { panel: { watt: 435 }, inverter: DEYE }).error, "no_panel");
  assert.equal(roofStrings([side("a", 10)], { panel: PANEL, inverter: { ...DEYE, maxDcV: 30 } }).error, "incompatible");
});

test("cable: a DC route carries plus and minus for every string, the climb included; an AC route is one cable", () => {
  const dc = { id: "d", kind: "dc", path: ll([[0, 0], [6, 0], [6, 4]]), dropM: 3 };
  const ac = { id: "a", kind: "ac", path: ll([[6, 4], [6, 9]]) };
  assert.ok(Math.abs(routeLengthM(dc.path) - 10) < 0.01);
  const r = cableRuns([dc, ac, { id: "x", kind: "dc", path: [] }], 2);
  assert.equal(r.routes.length, 2);
  assert.ok(Math.abs(r.dcM - 13 * 2 * 2) < 0.05);
  assert.ok(Math.abs(r.acM - 5) < 0.05);
});

test("a panel taken out by hand stays out, its row's rails shorten, and it can be shown to put back", () => {
  const plane = { id: "a", polygon: ll(rect(0, 0, 14, 9)), tiltDeg: 30, azimuthDeg: 0, roofType: "tile" };
  const full = fitSidesFor({ planes: [plane] }, DIMS)[0];
  const target = full.panels[1];
  const less = fitSidesFor({ planes: [{ ...plane, skip: [mid(target)] }] }, DIMS)[0];
  assert.equal(less.count, full.count - 1);
  assert.equal(less.skipped.length, 1);
  assert.deepEqual(less.skipped[0], target);
  assert.equal(less.rows.reduce((s, r) => s + r.count, 0), less.count);
  // taking out the row's first panel shortens its rails by one panel and a gap
  const first = fitSidesFor({ planes: [{ ...plane, skip: [mid(full.panels[0])] }] }, DIMS)[0];
  assert.ok(first.rows[0].lengthM < full.rows[0].lengthM - 1);
  // a point off every panel takes nothing out; a roof without skip points is exactly as before
  const off = fitSidesFor({ planes: [{ ...plane, skip: [ll([[30, 30]])[0]] }] }, DIMS)[0];
  assert.equal(off.count, full.count);
  assert.deepEqual(fitSidesFor({ planes: [plane] }, DIMS), fitSidesFor({ planes: [{ ...plane, skip: [] }] }, DIMS));
  // junk in the saved list is ignored
  assert.deepEqual(cleanSkip([[1, 2], ["x", 3], [200, 0], null, [47, 28]]), [[1, 2], [47, 28]]);
  assert.deepEqual(skipPanels({ panels: [], rows: [], count: 0 }, [[1, 2]]).skipped, []);
});
