import test from "node:test";
import assert from "node:assert/strict";
import { roofTile } from "./roofTile.js";

// a roof of about 12 by 8 metres in Durlești, two sides, with three panels on the first one
const R = [[47.02198, 28.7595], [47.02198, 28.75966], [47.02194, 28.75966], [47.02194, 28.7595]];
const S = [[47.02194, 28.7595], [47.02194, 28.75966], [47.0219, 28.75966], [47.0219, 28.7595]];
const P = [0, 1, 2].map((i) => [[47.02197, 28.75952 + i * 2e-5], [47.02197, 28.75953 + i * 2e-5], [47.02195, 28.75953 + i * 2e-5], [47.02195, 28.75952 + i * 2e-5]]);
const nums = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

test("a drawn roof becomes two paths round its middle, and a box that holds them", () => {
  const t = roofTile({ sides: [{ polygon: R }, { polygon: S }], panels: [P, []] });
  assert.deepEqual(t.at.map((v) => +v.toFixed(5)), [47.02194, 28.75958]);
  assert.equal(t.ring.match(/M/g).length, 2);
  assert.equal(t.panels.match(/M/g).length, 3);
  assert.equal(t.panels.match(/Z/g).length, 3);
  const all = nums(t.ring);
  assert.ok(all.every((v) => Math.abs(v) <= t.half), "nothing of the roof is outside its box");
  assert.ok(Math.abs(Math.max(...all) + Math.min(...all)) < 0.3, "it stands in the middle");
  assert.ok(nums(t.panels).every((v) => Math.abs(v) <= t.half));
  // 12 metres at this level are about 30 pixels: the drawing is to scale with the photograph
  assert.ok(t.half > 10 && t.half < 20, `half ${t.half}`);
});

test("no roof, or one that cannot be read, is no picture", () => {
  assert.equal(roofTile(null), null);
  assert.equal(roofTile({ sides: [], panels: [] }), null);
  assert.equal(roofTile({ sides: [{ polygon: [[47, 28], [47, 28.1]] }], panels: [] }), null);
  assert.equal(roofTile({ sides: [{ polygon: [[47, 28], [NaN, 28.1], [47.1, 28]] }], panels: [] }), null);
  assert.equal(roofTile({ sides: [{ polygon: R }] }).panels, "");
});
