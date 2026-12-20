import { test } from "node:test";
import assert from "node:assert/strict";
import { airMass, clearSkyDni, sunSteps } from "./sunPath.js";
import { roofShade, shadedPanels } from "./roofShade.js";
import { fitSidesFor, unproject } from "./roofLayout.js";
import { roofFromOutline } from "./roofShapes.js";

// A house in Chisinau: rings written in metres east and north of a corner.
const LAT = 47.02, LON = 28.83;
const ll = (xy) => unproject(xy, LAT, LON);
const DIMS = { w: 1909, h: 1134 };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const steps = sunSteps(LAT, LON);

test("clear-day direct sun: about 947 W/m2 overhead, less through more air, none below the horizon", () => {
  assert.ok(Math.abs(airMass(90) - 1) < 0.001);
  assert.ok(Math.abs(clearSkyDni(90) - 947) < 2, String(clearSkyDni(90)));
  assert.ok(clearSkyDni(10) < clearSkyDni(30) && clearSkyDni(30) < clearSkyDni(60));
  assert.equal(clearSkyDni(0), 0);
  assert.equal(clearSkyDni(-5), 0);
});

test("the sun's year in Chisinau: about 66.4 degrees at noon in June, 19.6 in December", () => {
  const top = (m) => Math.max(...steps.filter((s) => s.month === m).map((s) => s.el));
  // the half-hour steps can miss true noon by a few tenths of a degree
  assert.ok(top(6) > 65.5 && top(6) < 66.8, String(top(6)));
  assert.ok(top(12) > 19 && top(12) < 20.2, String(top(12)));
  assert.ok(steps.every((s) => s.el > 2 && s.dni > 0));
  assert.ok(steps.length > 250 && steps.length < 400, String(steps.length));
  for (const s of steps) assert.ok(Math.abs(Math.hypot(...s.s) - 1) < 1e-9);
});

function shadeOf(design) {
  const fits = fitSidesFor(design, DIMS);
  return { fits, shade: roofShade(design, fits, { steps }) };
}

test("an open roof facing south loses nothing", () => {
  const design = { planes: [{ id: "a", polygon: ll(rect(0, 0, 10, 6)), tiltDeg: 30, azimuthDeg: 0, roofType: "tile" }] };
  const { fits, shade } = shadeOf(design);
  assert.ok(fits[0].count > 10);
  assert.equal(shade.lossPct, 0);
  assert.ok(shade.sides[0].panels.every((x) => x === 0));
});

test("a 2 m chimney on the roof shades the panels beside it most, morning and evening; the roof rising behind it stays clear", () => {
  const plane = { id: "a", polygon: ll(rect(0, 0, 12, 7)), tiltDeg: 30, azimuthDeg: 0, roofType: "tile" };
  const chimney = { id: "c", kind: "chimney", heightM: 2, polygon: ll(rect(5.5, 0.6, 6.5, 1.4)) };
  const { fits, shade } = shadeOf({ planes: [plane], obstacles: [chimney] });
  const loss = shade.sides[0].panels;
  assert.ok(shade.lossPct > 0, "the side loses some sun");
  const mid = (ring) => ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
  const nearest = (xy) => { const pt = ll([xy])[0]; return fits[0].panels.map((r, i) => ({ i, d: Math.hypot(mid(r)[0] - pt[0], mid(r)[1] - pt[1]) })).sort((a, b) => a.d - b.d)[0].i; };
  // the panel in the same row next to it loses a real share (the low sun from east and west)
  const beside = loss[nearest([4.9, 1.1])];
  assert.ok(beside > 0.1, `beside: ${beside}`);
  // the far corner of the next row up loses far less
  assert.ok(loss[nearest([10.7, 2.8])] < beside / 10, `far: ${loss[nearest([10.7, 2.8])]}`);
  assert.equal(Math.max(...loss), Math.max(beside, loss[nearest([7.2, 1.1])]));
  // a low vent takes much less than the chimney
  const vent = { ...chimney, kind: "vent", heightM: 0.4 };
  const v = shadeOf({ planes: [plane], obstacles: [vent] }).shade;
  assert.ok(v.lossPct < shade.lossPct, `${v.lossPct} vs ${shade.lossPct}`);
});

test("a gable's own ridge never shades its south side", () => {
  const roof = roofFromOutline("gable", ll(rect(0, 0, 12, 8)), { pitch: 35 });
  const planes = roof.sides.map((s, i) => ({ id: "g" + i, ...s, roofType: "tile" }));
  const { shade } = shadeOf({ planes });
  const south = shade.sides.find((s) => planes.find((p) => p.id === s.id).azimuthDeg === 0);
  assert.ok(south);
  assert.equal(south.lossPct, 0);
});

test("a higher part of the building shades the flat roof beside it; the same part at the same height does not", () => {
  const low = { id: "low", polygon: ll(rect(0, 0, 10, 8)), tiltDeg: 15, azimuthDeg: 0, roofType: "flat", heightM: 0 };
  const tall = { id: "tall", polygon: ll(rect(0, -6, 10, 0)), tiltDeg: 15, azimuthDeg: 0, roofType: "flat", heightM: 4 };
  const withStep = shadeOf({ planes: [low, tall] }).shade.sides.find((s) => s.id === "low");
  assert.ok(withStep.lossPct > 1, String(withStep.lossPct));
  const level = shadeOf({ planes: [low, { ...tall, heightM: 0 }] }).shade.sides.find((s) => s.id === "low");
  assert.equal(level.lossPct, 0);
});

test("a tall tree south of the house takes sun; a tree with no height recorded takes none", () => {
  const plane = { id: "a", polygon: ll(rect(0, 0, 10, 6)), tiltDeg: 30, azimuthDeg: 0, roofType: "tile" };
  const crown = [];
  for (let i = 0; i < 16; i++) crown.push([5 + 2 * Math.cos((i * Math.PI) / 8), -4 + 2 * Math.sin((i * Math.PI) / 8)]);
  const tree = { id: "t", kind: "tree", heightM: 8, polygon: ll(crown) };
  assert.ok(shadeOf({ planes: [plane], obstacles: [tree] }).shade.lossPct > 2);
  assert.equal(shadeOf({ planes: [plane], obstacles: [{ ...tree, heightM: 0 }] }).shade.lossPct, 0);
});

test("the shade month by month: a tree south of the house takes most in winter, and the months add up to the year", () => {
  const plane = { id: "a", polygon: ll(rect(0, 0, 10, 6)), tiltDeg: 30, azimuthDeg: 0, roofType: "tile" };
  const crown = [];
  for (let i = 0; i < 16; i++) crown.push([5 + 2 * Math.cos((i * Math.PI) / 8), -4 + 2 * Math.sin((i * Math.PI) / 8)]);
  const { shade } = shadeOf({ planes: [plane], obstacles: [{ id: "t", kind: "tree", heightM: 8, polygon: ll(crown) }] });
  const m = shade.sides[0].monthly;
  assert.equal(m.length, 12);
  assert.ok(m.some((v) => v > 0), "a shaded side has shade in some month");
  // the low winter sun passes behind the crown; the high summer sun clears it
  assert.ok(m[11] > m[5], `December ${m[11]} over June ${m[5]}`);
  // the months, weighted by the direct sun each brings to the side, give the year's figure back
  const n = [0, -Math.sin((30 * Math.PI) / 180), Math.cos((30 * Math.PI) / 180)];
  const got = new Array(12).fill(0);
  for (const st of steps) { const c = n[0] * st.s[0] + n[1] * st.s[1] + n[2] * st.s[2]; if (c > 0 && st.dni > 0) got[st.month - 1] += st.dni * c; }
  const year = got.reduce((a, g, i) => a + g * m[i], 0) / got.reduce((a, g) => a + g, 0);
  assert.ok(Math.abs(year * 100 - shade.sides[0].lossPct) < 0.2, `${year * 100} vs ${shade.sides[0].lossPct}`);
});

test("the panels to take out are the ones past the limit, by their middles", () => {
  const plane = { id: "a", polygon: ll(rect(0, 0, 12, 7)), tiltDeg: 30, azimuthDeg: 0, roofType: "tile" };
  const chimney = { id: "c", kind: "chimney", heightM: 2.5, polygon: ll(rect(5.5, 0.6, 6.5, 1.4)) };
  const { fits, shade } = shadeOf({ planes: [plane], obstacles: [chimney] });
  const over = shadedPanels(fits, shade, 5);
  const expected = shade.sides[0].panels.filter((x) => x > 0.05).length;
  assert.equal(over.length, expected);
  assert.ok(over.every((o) => o.id === "a" && o.at.length === 2));
  assert.equal(shadedPanels(fits, shade, 100).length, 0);
  // the same roof gives the same answer every time
  assert.deepEqual(roofShade({ planes: [plane], obstacles: [chimney] }, fits, { steps }), shade);
});
