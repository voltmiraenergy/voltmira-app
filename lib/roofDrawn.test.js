// the roof as the client's offer shows it, and the client map after it: never more panels than the offer sells, and the same
// ones the roof designer would place. The offer freezes this (lib/proposalSnapshot.js), so a change here changes every new offer
import { test } from "node:test";
import assert from "node:assert/strict";
import { roofDrawn } from "./roofDrawn.js";
import { fitSidesFor, limitPanels, unproject } from "./roofLayout.js";
import { PANELS } from "./supplierCatalog.js";

const at = (x, y) => unproject([[x, y]], 47.02194, 28.75955)[0];
const box = (x0, y0, x1, y1) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
// azimuthDeg is measured from south here, as in PVGIS: 0 is south, 180 north
const south = { id: "a", polygon: box(0, 0, 12, 6), tiltDeg: 30, azimuthDeg: 0 }, north = { id: "b", polygon: box(0, 6, 12, 12), tiltDeg: 30, azimuthDeg: 180 };
const design = { planes: [north, south], obstacles: [{ id: "o", polygon: box(5, 2, 6, 3) }], layout: { orientation: "portrait" } };
const line = (p, qty) => ({ kind: "panel", brand: p.brand, model: p.model, qty, watt: p.watt });
const count = (d) => d.panels.map((x) => x.length);

test("nothing drawn: there is no roof to show", () => {
  for (const d of [null, undefined, {}, { planes: [] }, { planes: [{ id: "a" }] }, { planes: [{ id: "a", polygon: [[47, 28], [47, 29]] }] }]) {
    assert.equal(roofDrawn({ design: d, bom: [], kw: 6 }), null);
  }
});

test("only the panels the offer sells, on the side that faces south first", () => {
  const p = PANELS.find((x) => x.dimensionsMm);
  const d = roofDrawn({ design, bom: [line(p, 6)], kw: 6 });
  assert.equal(d.modules, 6);
  assert.deepEqual(d.sides.map((s) => s.id), ["b", "a"], "the sides in the order they were drawn");
  assert.deepEqual(count(d), [0, 6]);
  assert.equal(d.obstacles.length, 1);
  // an offer that sells more than the roof holds shows what fits, not more
  const full = roofDrawn({ design, bom: [line(p, 500)], kw: 200 });
  assert.ok(count(full)[0] > 0 && count(full)[1] > 6 && count(full).reduce((a, b) => a + b, 0) < 500);
});

test("exactly what the roof designer places for the panel on the list, turned as it was turned", () => {
  const p = PANELS.find((x) => x.dimensionsMm);
  for (const layout of [undefined, { orientation: "portrait" }, { orientation: "landscape" }]) for (const qty of [3, 14, 40]) {
    const one = { ...design, layout }, want = limitPanels(fitSidesFor(one, p.dimensionsMm), qty).map((f) => f.panels);
    assert.deepEqual(roofDrawn({ design: one, bom: [line(p, qty)], kw: 5 }).panels, want, `${layout?.orientation || "as it comes"}, ${qty}`);
  }
});

test("without a list of materials the power decides how many, and a side without an outline is left out", () => {
  const d = roofDrawn({ design: { ...design, planes: [{ id: "x", polygon: null }, south] }, bom: null, kw: 5 });
  assert.equal(d.sides.length, 1);
  assert.equal(d.panels.length, 1);
  assert.ok(d.modules >= 8 && d.modules <= 13, `5 kW is about ten panels, not ${d.modules}`);
  assert.equal(count(d)[0], d.modules);
});
