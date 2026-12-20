// lib/buildingOutline.test.js: the buildings round a pin from an Overpass answer, tidied and guessed into a roof shape;
// the pitch from two heights; a side's own panel direction; the site check.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildingsQuery, parseBuildings, tidyOutline, roofGuess } from "./buildingOutline.js";
import { pitchFromHeights, sideRunM, roofFromOutline } from "./roofShapes.js";
import { fitSidesFor, unproject } from "./roofLayout.js";
import { siteCheck } from "./siteCheck.js";

const LAT = 47.02, LON = 28.83;
const ll = (xy) => unproject(xy, LAT, LON);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// an outline as Overpass gives it: closed, as {lat, lon}
const geom = (xy) => { const r = ll(xy); return [...r, r[0]].map(([lat, lon]) => ({ lat, lon })); };
const way = (id, xy, tags = { building: "house" }) => ({ type: "way", id, tags, geometry: geom(xy) });

test("the query asks for buildings within 40 m of the pin, ways and multipolygons, with their outlines", () => {
  const q = buildingsQuery(LAT, LON);
  assert.match(q, /way\["building"\]\(around:40,47\.020000,28\.830000\)/);
  assert.match(q, /relation\["building"\]\["type"="multipolygon"\]\(around:40,/);
  assert.match(q, /out geom;$/);
  assert.match(buildingsQuery(LAT, LON, 500), /around:100,/, "never wider than 100 m");
});

test("the building under the pin comes first, then the nearest; tiny sheds and big blocks are left out", () => {
  const json = { elements: [
    way(1, rect(20, 0, 30, 8)),                                   // 20 m east
    way(2, rect(-6, -4, 6, 4), { building: "house", "roof:shape": "hipped" }), // under the pin
    way(3, rect(-2, 12, 0, 14)),                                  // 4 m2: a shed
    way(4, rect(-40, -40, 40, 40)),                               // 6,400 m2
    way(2, rect(-6, -4, 6, 4)),                                   // the same way twice
    { type: "relation", id: 9, tags: { building: "yes", type: "multipolygon" }, members: [{ type: "way", role: "outer", geometry: geom(rect(-20, -20, -12, -14)) }] },
    { type: "relation", id: 10, tags: { building: "yes" }, members: [{ type: "way", role: "outer", geometry: geom(rect(0, 0, 1, 1)) }, { type: "way", role: "outer", geometry: geom(rect(3, 3, 4, 4)) }] },
  ] };
  const got = parseBuildings(json, { lat: LAT, lon: LON });
  assert.deepEqual(got.map((b) => b.id), ["w2", "r9", "w1"]);
  assert.equal(got[0].inside, true);
  assert.equal(got[0].distM, 0);
  assert.equal(got[0].roofShape, "hip");
  assert.ok(Math.abs(got[0].areaM2 - 96) < 0.5);
  assert.ok(Math.abs(got[2].distM - 20) < 0.2);
  assert.equal(got[0].ring.length, 4, "the closing point is dropped");
  assert.deepEqual(parseBuildings({}, { lat: LAT, lon: LON }), []);
});

test("a wall with a node in its middle and a small jog tidies to four square corners: a gable roof", () => {
  // 12 x 8 m with a node half way along the south wall, a 20 cm jog on the east wall, and corners a little off square
  const xy = [[0, 0], [6, 0.05], [12, 0], [12.1, 3.9], [12.3, 4.1], [12.2, 8], [0.1, 8.1]];
  const t = tidyOutline(ll(xy));
  assert.equal(t.corners, 4);
  assert.equal(t.square, true);
  const g = roofGuess({ ring: ll(xy) });
  assert.equal(g.kind, "gable");
  assert.equal(g.ridge, "long");
  const roof = roofFromOutline(g.kind, g.ring, { pitch: 30 });
  assert.equal(roof.sides.length, 2, "the designer can split it");
});

test("the shape recorded in OpenStreetMap wins; six square corners make an L; anything else is drawn by hand", () => {
  assert.equal(roofGuess({ ring: ll(rect(0, 0, 12, 8)), roofShape: "hip" }).kind, "hip");
  assert.equal(roofGuess({ ring: ll(rect(0, 0, 12, 8)), ridge: "short" }).ridge, "short");
  const L = [[0, 0], [14, 0], [14, 6], [6, 6], [6, 12], [0, 12]];
  const gl = roofGuess({ ring: ll(L) });
  assert.equal(gl.kind, "l");
  assert.equal(roofFromOutline("l", gl.ring, { pitch: 30 }).sides.length, 4);
  assert.equal(roofGuess({ ring: ll(L), roofShape: "flat" }).kind, null, "a flat L is drawn by hand");
  // a house with a bay: eight corners
  const bay = [[0, 0], [12, 0], [12, 8], [8, 8], [8, 10], [4, 10], [4, 8], [0, 8]];
  assert.equal(roofGuess({ ring: ll(bay) }).kind, null);
  // a slanted wall: not square
  assert.equal(roofGuess({ ring: ll([[0, 0], [12, 0], [14, 8], [0, 8]]) }).kind, null);
});

test("a pitch from the ridge's height above the eaves and the level distance to it", () => {
  assert.equal(pitchFromHeights(2.5, 4.33), 30);
  assert.equal(pitchFromHeights(3, 3), 45);
  assert.equal(pitchFromHeights(0, 4), null);
  assert.equal(pitchFromHeights(2, ""), null);
  assert.equal(pitchFromHeights(20, 2), null, "steeper than 70 degrees is a typo");
  // a gable side of a 12 x 8 m house: 4 m from the eaves to the ridge
  const roof = roofFromOutline("gable", ll(rect(0, 0, 12, 8)), { pitch: 30 });
  for (const s of roof.sides) assert.ok(Math.abs(sideRunM(s.polygon, s.azimuthDeg) - 4) < 0.01);
});

test("a side's own panel direction beats the roof's setting, here and wherever the roof is fitted", () => {
  const plane = { id: "a", polygon: ll(rect(0, 0, 12, 6)), tiltDeg: 0, azimuthDeg: 0, roofType: "tile" };
  const dims = { w: 1134, h: 1722 };
  const shapeOf = (sd) => {
    const f = fitSidesFor(sd, dims)[0];
    const xy = f.panels[0].map(([la, lo]) => [(lo - LON) * 111320 * Math.cos(LAT * Math.PI / 180), (la - LAT) * 110540]);
    const w = Math.hypot(xy[1][0] - xy[0][0], xy[1][1] - xy[0][1]), h = Math.hypot(xy[3][0] - xy[0][0], xy[3][1] - xy[0][1]);
    return w > h ? "wide" : "tall";
  };
  const portrait = shapeOf({ planes: [plane], layout: { orientation: "portrait" } });
  const landscape = shapeOf({ planes: [plane], layout: { orientation: "landscape" } });
  assert.notEqual(portrait, landscape, "the two settings lay the panel differently");
  assert.equal(shapeOf({ planes: [{ ...plane, orient: "landscape" }], layout: { orientation: "portrait" } }), landscape);
  assert.equal(shapeOf({ planes: [{ ...plane, orient: "portrait" }], layout: { orientation: "landscape" } }), portrait);
  assert.equal(shapeOf({ planes: [{ ...plane, orient: "nonsense" }], layout: { orientation: "portrait" } }), portrait);
});

test("the site check: an edge per roof, a pitch per side with panels, a height per obstacle", () => {
  const sd = {
    planes: [
      { id: "a", group: "g", tiltSource: "estimated" },
      { id: "b", group: "g", tiltSource: "typed", edgesMeasured: [false, true] },
      { id: "c", tiltSource: "measured" },
      { id: "d", tiltSource: "estimated" },
    ],
    obstacles: [{ id: "o1", heightTyped: true }, { id: "o2" }],
  };
  const c = siteCheck(sd, { a: 6, b: 6, c: 4, d: 0 });
  assert.deepEqual(c.edges, { done: 1, total: 2 }, "the gable has an edge measured, the side on its own has none; the empty side is no roof");
  assert.deepEqual(c.pitches, { done: 2, total: 3 });
  assert.deepEqual(c.heights, { done: 1, total: 2 });
  assert.equal(c.ready, false);
  const done = siteCheck({
    planes: [{ ...sd.planes[0], tiltSource: "measured" }, sd.planes[1], { ...sd.planes[2], edgesMeasured: [true] }],
    obstacles: [{ id: "o1", heightTyped: true }],
  }, { a: 6, b: 6, c: 4 });
  assert.equal(done.ready, true);
  assert.equal(siteCheck({ planes: [] }, {}).ready, false, "nothing on the roof: nothing to verify");
});
