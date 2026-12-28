// names on the client map: none over another, none over a point, none off the map, the important ones first
import { test } from "node:test";
import assert from "node:assert/strict";
import { placeLabels, stemOf, together } from "./labelPlaces.js";

const BOX = { x0: 0, y0: 0, x1: 900, y1: 700 };
// the same "random" points on every run
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const cloud = (n, seed, spread = 1) => {
  const rnd = seeded(seed);
  return Array.from({ length: n }, () => ({ x: 450 + (rnd() - 0.5) * 860 * spread, y: 350 + (rnd() - 0.5) * 660 * spread, w: 80 + rnd() * 90, h: 30, r: 7 }));
};
const rects = (items, at) => items.map((t, i) => at[i] && { i, x0: t.x + at[i].dx, y0: t.y + at[i].dy, x1: t.x + at[i].dx + t.w, y1: t.y + at[i].dy + t.h }).filter(Boolean);
const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const covers = (r, p) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1;

test("no label touches another, covers a point, or leaves the map, however crowded it is", () => {
  const panel = { x0: 0, y0: 0, x1: 300, y1: 700 };
  for (const [n, spread] of [[6, 1], [25, 1], [60, 0.7], [140, 0.4]]) for (const seed of [1, 2, 3]) {
    const items = cloud(n, seed, spread), at = placeLabels(items, BOX, [panel]), shown = rects(items, at);
    assert.ok(shown.length > 0, `${n} points: something is named`);
    for (const r of shown) {
      assert.ok(r.x0 >= BOX.x0 - 0.5 && r.y0 >= BOX.y0 - 0.5 && r.x1 <= BOX.x1 + 0.5 && r.y1 <= BOX.y1 + 0.5, "on the map");
      assert.ok(!meet(r, panel), "not under the panel");
      items.forEach((p, i) => assert.ok(i === r.i || !covers(r, p), "over nobody's point"));
      for (const o of shown) assert.ok(o === r || !meet(r, o), "over no other label");
    }
  }
});

test("a point on its own is named right beside it; with room, everybody is named", () => {
  const [one] = placeLabels([{ x: 400, y: 300, w: 120, h: 30, r: 7 }], BOX);
  assert.deepEqual(one, { dx: 12, dy: -15 });
  const far = Array.from({ length: 20 }, (_, i) => ({ x: 60 + (i % 5) * 180, y: 80 + Math.floor(i / 5) * 160, w: 110, h: 30, r: 7 }));
  assert.ok(placeLabels(far, BOX).every(Boolean));
});

test("on the same crowded spot the first ones are named, the rest stay points", () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ x: 450 + (i % 6) * 14, y: 350 + Math.floor(i / 6) * 14, w: 130, h: 30, r: 7 }));
  const at = placeLabels(items, BOX);
  assert.ok(at[0], "the most important one");
  assert.ok(at.some((x) => !x), "not everybody fits");
});

test("the most important name is never the one left out for the sake of the others", () => {
  // a phone's map of the whole country: a large town in the middle, seven more round it, two lines under each name
  const round = [[124, 72], [189, 73], [166, 112], [157, 165], [261, 217], [213, 250], [183, 287]].map(([x, y]) => ({ x, y, w: 146, h: 40, r: 13 }));
  const box = { x0: 6, y0: 6, x1: 384, y1: 350 }, at = placeLabels([{ x: 224, y: 181, w: 150, h: 40, r: 13 }, ...round], box, [{ x0: 12, y0: 12, x1: 81, y1: 56 }]);
  assert.ok(at[0], "the large town has its name");
  assert.ok(at.filter(Boolean).length >= 4, "and most of the others still do");
  // whoever is alone among points nobody names has a place; the same one keeps a name, wherever it is, once the rest want theirs
  for (const seed of [3, 4, 5, 6, 7, 8]) {
    const items = cloud(40, seed, 0.35), alone = placeLabels(items.map((t, i) => (i ? { ...t, w: 0 } : t)), BOX)[0];
    assert.equal(!!placeLabels(items, BOX)[0], !!alone, `crowd ${seed}`);
  }
});

test("a point without a label is never covered, and only so many labels are tried", () => {
  const at = placeLabels([{ x: 100, y: 100, w: 100, h: 30, r: 7 }, { x: 170, y: 100, w: 0, h: 0, r: 16 }], BOX);
  assert.ok(at[0] && !at[1]);
  const r = { x0: 100 + at[0].dx, y0: 100 + at[0].dy, x1: 200 + at[0].dx, y1: 130 + at[0].dy };
  assert.ok(!covers(r, { x: 170, y: 100 }));
  assert.equal(placeLabels(cloud(80, 5), BOX, [], { max: 10 }).filter(Boolean).length <= 10, true);
  assert.deepEqual(placeLabels([], BOX), []);
});

test("sixty names take no time a person would notice", () => {
  const items = cloud(200, 9, 0.8), t0 = performance.now();
  for (let i = 0; i < 5; i++) placeLabels(items, BOX);
  assert.ok((performance.now() - t0) / 5 < 250, "well under a quarter of a second, on a slow machine too");
});

test("a name stays where it was while there is room for it, and moves when there is not", () => {
  const one = { x: 400, y: 300, w: 120, h: 30, r: 7 }, was = { dx: -132, dy: -15 };
  assert.deepEqual(placeLabels([{ ...one, was }], BOX), [was], "left of its point, as before");
  const [now] = placeLabels([{ ...one, was }], BOX, [{ x0: 200, y0: 200, x1: 380, y1: 400 }]);
  assert.ok(now && now.dx > 0, "something stands there now");
});

test("a line ties a label that stepped aside to its point, and only then", () => {
  assert.equal(stemOf({ dx: 12, dy: -15 }, { w: 100, h: 30 }), null);
  const s = stemOf({ dx: 40, dy: -15 }, { w: 100, h: 30 });
  assert.equal(s.l, 40);
  assert.equal(s.a, 0);
});

test("points on top of each other become one, on the first one's place", () => {
  const pts = [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 100, y: 0 }, { x: 8, y: 0 }];
  assert.deepEqual(together(pts, (p) => p, 17).map((g) => g.length), [3, 1]);
  assert.equal(together(pts, (p) => p, 17)[0][0], pts[0]);
});
