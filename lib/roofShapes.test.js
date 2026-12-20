import { test } from "node:test";
import assert from "node:assert/strict";
import { squareXY, squareRing, roofFromOutline, edgeLengths, edgeStretch, applyStretch, moveRings, turnRings, azimuthOfDown, downOf } from "./roofShapes.js";
import { polygonAreaM2, project } from "./roofLayout.js";

// At the equator one degree is the same length both ways, so a ring in metres maps to [lat, lon] by one factor.
const M = 1 / (6371000 * Math.PI / 180);
const ll = (xy) => xy.map(([x, y]) => [y * M, x * M]);
const xyOf = (ring) => project(ring, 0, 0);
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b} (within ${tol})`);
const corners = (xy) => xy.map((p, i) => {
  const a = xy[(i + xy.length - 1) % xy.length], b = xy[(i + 1) % xy.length];
  const u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]];
  return (Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI;
});

test("azimuth and downslope direction agree with PVGIS: 0 south, -90 east, 90 west, 180 north", () => {
  near(azimuthOfDown([0, -1]), 0);
  near(azimuthOfDown([1, 0]), -90);
  near(azimuthOfDown([-1, 0]), 90);
  near(Math.abs(azimuthOfDown([0, 1])), 180);
  for (const az of [-135, -90, -30, 0, 45, 90, 180]) {
    const back = azimuthOfDown(downOf(az));
    near(Math.abs(((back - az + 540) % 360) - 180), 0, 1e-9);
  }
});

test("an outline clicked a little off square comes back square, close to what was drawn", () => {
  const drawn = [[0.1, -0.15], [10.2, 0.2], [10.05, 6.1], [-0.12, 5.85]];
  const r = squareXY(drawn);
  assert.equal(r.changed, true);
  assert.equal(r.ring.length, 4);
  for (const a of corners(r.ring)) near(a, 90, 1e-6);
  const area = Math.abs(r.ring.reduce((s, p, i) => { const q = r.ring[(i + 1) % 4]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
  near(area, 61, 1.5);
});

test("a slanted edge keeps its direction, and a shape that is not meant to be square stays as drawn", () => {
  // a cut corner at 45 degrees: the three square walls are trued, the slant is kept
  const cut = squareXY([[0, 0], [10, 0.1], [10, 4], [7, 7.05], [0, 7]]);
  assert.equal(cut.ring.length, 5);
  const slant = cut.ring.map((p, i) => { const q = cut.ring[(i + 1) % 5]; return (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI; });
  assert.ok(slant.some((a) => Math.abs(Math.abs(a) - 135) < 3), "the 45 degree edge is still there");
  // a rhombus at 60 degrees is nowhere near square: unchanged
  const rh = [[0, 0], [8, 0], [12, 6.9], [4, 6.9]];
  assert.equal(squareXY(rh).changed, false);
});

test("squareRing works on [lat, lon] corners and leaves an already square outline alone", () => {
  const sq = ll([[0, 0], [10, 0], [10, 6], [0, 6]]);
  assert.equal(squareRing(sq).changed, false);
  const off = ll([[0, 0], [10, 0.3], [10, 6], [0, 6]]);
  const r = squareRing(off);
  assert.equal(r.changed, true);
  for (const a of corners(xyOf(r.ring))) near(a, 90, 1e-6);
});

test("a gable roof on a 10 x 6 m house running east-west: two sides facing south and north, 30 m2 each", () => {
  const r = roofFromOutline("gable", ll([[0, 0], [10, 0], [10, 6], [0, 6]]), { pitch: 30 });
  assert.equal(r.error, undefined);
  assert.equal(r.sides.length, 2);
  const az = r.sides.map((s) => Math.abs(s.azimuthDeg)).sort((a, b) => a - b);
  assert.deepEqual(az, [0, 180]);
  for (const s of r.sides) { near(polygonAreaM2(s.polygon), 30, 0.01); assert.equal(s.tiltDeg, 30); }
  // the ridge runs the length of the house, along its middle
  const [a, b] = xyOf(r.ridge);
  near(Math.hypot(b[0] - a[0], b[1] - a[1]), 10, 1e-6);
  near(a[1], 3, 1e-6);
});

test("the ridge can be turned to run across the house", () => {
  const r = roofFromOutline("gable", ll([[0, 0], [10, 0], [10, 6], [0, 6]]), { ridge: "short" });
  const az = r.sides.map((s) => s.azimuthDeg).sort((a, b) => a - b);
  assert.deepEqual(az, [-90, 90]);
  for (const s of r.sides) near(polygonAreaM2(s.polygon), 30, 0.01);
});

test("a hip roof on 10 x 6 m: two trapezoids of 21 m2 and two triangles of 9 m2, facing the four ways", () => {
  const r = roofFromOutline("hip", ll([[0, 0], [10, 0], [10, 6], [0, 6]]), { pitch: 25 });
  assert.equal(r.sides.length, 4);
  const byAz = Object.fromEntries(r.sides.map((s) => [Math.abs(s.azimuthDeg) === 180 ? 180 : s.azimuthDeg, polygonAreaM2(s.polygon)]));
  near(byAz[0], 21, 0.01); near(byAz[180], 21, 0.01); near(byAz[-90], 9, 0.01); near(byAz[90], 9, 0.01);
  near(Object.values(byAz).reduce((a, b) => a + b, 0), 60, 0.01);
  // a square house gets a pyramid: four triangles, no ridge
  const p = roofFromOutline("hip", ll([[0, 0], [8, 0], [8, 8], [0, 8]]));
  assert.equal(p.sides.length, 4);
  for (const s of p.sides) { assert.equal(s.polygon.length, 3); near(polygonAreaM2(s.polygon), 16, 0.01); }
  assert.equal(p.ridge, undefined);
});

test("a shed roof slopes toward the sun, or the other way when flipped; a flat roof gets south-facing racks", () => {
  const out = ll([[0, 0], [10, 0], [10, 6], [0, 6]]);
  const s = roofFromOutline("shed", out, { pitch: 10 });
  assert.equal(s.sides.length, 1);
  assert.equal(s.sides[0].azimuthDeg, 0);
  near(polygonAreaM2(s.sides[0].polygon), 60, 0.01);
  assert.equal(Math.abs(roofFromOutline("shed", out, { flip: true }).sides[0].azimuthDeg), 180);
  const f = roofFromOutline("flat", out);
  assert.equal(f.sides[0].roofType, "flat");
  assert.equal(f.sides[0].azimuthDeg, 0);
  assert.equal(f.sides[0].tiltDeg, 15);
});

test("an L-shaped house: main roof with a notch for the valleys, two wing sides, the plan area adds up", () => {
  // main arm 12 x 6, wing 4 wide reaching 5 m south from the west end
  const outline = [[0, -5], [4, -5], [4, 0], [12, 0], [12, 6], [0, 6]];
  const r = roofFromOutline("l", ll(outline), { pitch: 35 });
  assert.equal(r.error, undefined);
  assert.equal(r.sides.length, 4);
  const areas = r.sides.map((s) => polygonAreaM2(s.polygon));
  near(areas.reduce((a, b) => a + b, 0), 12 * 6 + 4 * 5, 0.01);
  const byAz = Object.fromEntries(r.sides.map((s, i) => [Math.abs(s.azimuthDeg) === 180 ? 180 : s.azimuthDeg, areas[i]]));
  near(byAz[180], 36, 0.01);           // the north half of the main roof
  near(byAz[0], 36 - 4, 0.01);         // the south half, less the valley triangle the wing covers
  near(byAz[90], 12, 0.01);            // the wing's west side
  near(byAz[-90], 12, 0.01);           // the wing's east side
  for (const s of r.sides) assert.equal(s.tiltDeg, 35);
});

test("the same L drawn turned, mirrored, or with the wing wider than the main arm still adds up", () => {
  const base = [[0, -5], [4, -5], [4, 0], [12, 0], [12, 6], [0, 6]];
  const variants = [
    base.map(([x, y]) => [-y, x]),                       // turned 90 degrees
    base.map(([x, y]) => [-x, y]),                       // mirrored
    base.map(([x, y]) => [x * 0.8 - y * 0.6, x * 0.6 + y * 0.8]),  // turned about 37 degrees
  ];
  for (const v of variants) {
    const r = roofFromOutline("l", ll(v));
    assert.equal(r.error, undefined);
    near(r.sides.map((s) => polygonAreaM2(s.polygon)).reduce((a, b) => a + b, 0), 92, 0.02);
  }
  // the long arm narrower than the short one: the wider arm carries the main roof instead
  const wide = [[0, 0], [10, 0], [10, 3], [8, 3], [8, 9], [0, 9]];
  const w = roofFromOutline("l", ll(wide));
  assert.equal(w.error, undefined);
  near(w.sides.map((s) => polygonAreaM2(s.polygon)).reduce((a, b) => a + b, 0), 10 * 3 + 8 * 6, 0.02);
});

test("the wrong outline for a shape is refused with a reason", () => {
  assert.equal(roofFromOutline("gable", ll([[0, 0], [10, 0], [12, 4], [5, 8], [0, 6]])).error, "four");
  assert.equal(roofFromOutline("l", ll([[0, 0], [10, 0], [10, 6], [0, 6]])).error, "six");
  assert.equal(roofFromOutline("dome", ll([[0, 0], [10, 0], [10, 6]])).error, "outline");
});

test("edge lengths on the slope: the edges running down a 30 degree roof are 1/cos(30) longer than seen from above", () => {
  const side = ll([[0, 0], [10, 0], [10, 5], [0, 5]]);
  const e = edgeLengths(side, 30, 0);
  near(e[0].plan, 10); near(e[0].slope, 10);
  near(e[1].plan, 5); near(e[1].slope, 5 / Math.cos(Math.PI / 6));
  // flat: the same both ways
  for (const x of edgeLengths(side, 0, 0)) near(x.plan, x.slope);
});

test("a length typed in for one edge stretches the side along it; edges at right angles keep their length", () => {
  const side = ll([[0, 0], [10, 0], [10, 5], [0, 5]]);
  // the rafter measured on the roof: 6.5 m on the slope
  const st = edgeStretch(side, 1, 6.5, 30, 0);
  assert.ok(st);
  const out = applyStretch(side, st);
  const e = edgeLengths(out, 30, 0);
  near(e[1].slope, 6.5); near(e[3].slope, 6.5);
  near(e[0].plan, 10); near(e[2].plan, 10);
  // the eave typed as 11 m: the whole side gets longer, still a rectangle
  const out2 = applyStretch(side, edgeStretch(side, 0, 11, 30, 0));
  near(edgeLengths(out2, 30, 0)[2].plan, 11);
  for (const a of corners(xyOf(out2))) near(a, 90, 1e-6);
  // nonsense is not applied
  assert.equal(edgeStretch(side, 0, 0, 30, 0), null);
  assert.equal(edgeStretch(side, 0, 90, 30, 0), null);
});

test("a roof moves and turns as one piece", () => {
  const a = ll([[0, 0], [10, 0], [10, 5], [0, 5]]), b = ll([[0, 5], [10, 5], [10, 8], [0, 8]]);
  const [a2, b2] = moveRings([a, b], 1, -0.5);
  near(xyOf(a2)[0][0], 1); near(xyOf(a2)[0][1], -0.5); near(xyOf(b2)[2][0], 11);
  const [t] = turnRings([a], 90);
  const xy = xyOf(t);
  const w = Math.max(...xy.map((p) => p[0])) - Math.min(...xy.map((p) => p[0]));
  const h = Math.max(...xy.map((p) => p[1])) - Math.min(...xy.map((p) => p[1]));
  near(w, 5); near(h, 10);
  near(polygonAreaM2(t), 50, 0.01);
});
