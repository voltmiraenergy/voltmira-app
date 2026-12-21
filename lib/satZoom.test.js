import { test } from "node:test";
import assert from "node:assert/strict";
import { tileAt, deepestImageryZoom } from "./satZoom.js";

test("the tile holding a point is the standard slippy-map tile", () => {
  assert.deepEqual(tileAt(47.0105, 28.8638, 19), { x: 304179, y: 184383 });
});

test("the deepest real imagery is found level by level, and any failure keeps 18", async () => {
  const has = (levels) => async (url) => ({ ok: levels.some((z) => url.includes(`/tile/${z}/`)) });
  assert.equal(await deepestImageryZoom(47, 28.8, { fetchImpl: has([19]) }), 19);
  assert.equal(await deepestImageryZoom(47, 28.8, { fetchImpl: has([19, 20]) }), 20);
  assert.equal(await deepestImageryZoom(47, 28.8, { fetchImpl: has([]) }), 18);
  // a level 20 without 19 is never trusted
  assert.equal(await deepestImageryZoom(47, 28.8, { fetchImpl: has([20]) }), 18);
  assert.equal(await deepestImageryZoom(47, 28.8, { fetchImpl: async () => { throw new Error("offline"); } }), 18);
  assert.equal(await deepestImageryZoom(NaN, 28.8, { fetchImpl: has([19]) }), 18);
  const seen = [];
  await deepestImageryZoom(47, 28.8, { fetchImpl: async (u) => { seen.push(u); return { ok: false }; } });
  assert.match(seen[0], /blankTile=false$/);
});

import { photoDate, imageryLevel } from "./satZoom.js";

// a fake Esri: which levels have tiles, and the photo date its records give per metadata layer (10 = z18, 9 = z19, 8 = z20)
const esri = (levels, dates) => async (url) => {
  if (url.includes("/tile/")) return { ok: levels.some((z) => url.includes(`/tile/${z}/`)) };
  const layer = Number(url.match(/MapServer\/(\d+)\/query/)?.[1]);
  const d = dates[layer];
  return { ok: true, json: async () => ({ features: d ? [{ attributes: { SRC_DATE: d } }] : [] }) };
};

test("the photograph's date comes from Esri's record for that zoom level", async () => {
  assert.equal(await photoDate(47.058, 28.847, 18, { fetchImpl: esri([], { 10: 20250608 }) }), 20250608);
  assert.equal(await photoDate(47.058, 28.847, 19, { fetchImpl: esri([], {}) }), null);
  assert.equal(await photoDate(47.058, 28.847, 17, { fetchImpl: esri([], { 11: 20250608 }) }), null, "only 18 to 20");
  assert.equal(await photoDate(47.058, 28.847, 18, { fetchImpl: async () => { throw new Error("offline"); } }), null);
});

test("a deeper level is used only when it is the same photograph or newer than zoom 18's", async () => {
  // Chișinău as Esri had it on 2026-12-20: zoom 19 a 2018 photo, zoom 18 a 2025 one: stay on 18
  assert.equal(await imageryLevel(47.058, 28.847, { fetchImpl: esri([19], { 10: 20250608, 9: 20180612 }) }), 18);
  // București: both levels one September 2025 photo: the sharper level
  assert.equal(await imageryLevel(44.43, 26.1, { fetchImpl: esri([19], { 10: 20250905, 9: 20250905 }) }), 19);
  // zoom 20 older but zoom 19 newer: 19
  assert.equal(await imageryLevel(47, 28.8, { fetchImpl: esri([19, 20], { 10: 20240101, 9: 20250101, 8: 20200101 }) }), 19);
  // no deeper level, no records, or no answer: 18
  assert.equal(await imageryLevel(47, 28.8, { fetchImpl: esri([], { 10: 20250608 }) }), 18);
  assert.equal(await imageryLevel(47, 28.8, { fetchImpl: esri([19], {}) }), 18);
  assert.equal(await imageryLevel(47, 28.8, { fetchImpl: async () => { throw new Error("offline"); } }), 18);
});
