// lib/skyShare.test.js: known answers for taking the shade of what is drawn off a side's production (only the direct sun)
// and for reading PVGIS's monthly radiation (MRcalc) into the sky data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { directShares, withShade, withLoss, lossOf, roofShadePct, validSky, stepsAt, fetchSky } from "./skyShare.js";
import { skyFromMrcalc, getSky, skyKey } from "./pvgisSky.js";

const flat = new Array(12).fill(1);
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);
// Chișinău
const LAT = 47.02, LON = 28.83;
// a plausible year at the house: kWh/m² on level ground and the diffuse share, January first
const SKY = {
  hh: [37, 55, 98, 135, 172, 181, 186, 165, 117, 76, 39, 30],
  kd: [0.62, 0.56, 0.5, 0.45, 0.42, 0.4, 0.38, 0.38, 0.42, 0.5, 0.6, 0.65],
};

test("10% of the direct sun shaded with 40% of the light diffuse takes 6% off", () => {
  const out = withShade({ yieldPerKwp: 1300, monthlyShape: flat }, new Array(12).fill(0.1), new Array(12).fill(0.6));
  near(out.yieldPerKwp, 1300 * 0.94, 1e-6);
  assert.equal(out.shadePct, 6);
  near(out.monthlyShape.reduce((a, v) => a + v, 0), 12, 1e-9);
});

test("no shade leaves the production as it was; shade only in winter moves the months", () => {
  const none = withShade({ yieldPerKwp: 1250, monthlyShape: flat }, new Array(12).fill(0), new Array(12).fill(0.7));
  near(none.yieldPerKwp, 1250, 1e-9);
  assert.equal(none.shadePct, 0);
  const winter = [0.5, 0.3, 0, 0, 0, 0, 0, 0, 0, 0, 0.3, 0.5];
  const shape = [0.4, 0.6, 1, 1.3, 1.5, 1.6, 1.6, 1.5, 1.1, 0.8, 0.4, 0.2];
  const w = withShade({ yieldPerKwp: 1200, monthlyShape: shape }, winter, new Array(12).fill(0.5));
  // lost: (1200/12) × 0.5 × (0.4×0.5 + 0.6×0.3 + 0.4×0.3 + 0.2×0.5) = 100 × 0.5 × 0.6 = 30
  near(w.yieldPerKwp, 1170, 1e-6);
  assert.equal(w.shadePct, 2.5);
  // January lost a quarter, July nothing: its share of the year grows
  assert.ok(w.monthlyShape[6] > shape[6] * (12 / 12));
  assert.ok(w.monthlyShape[0] < shape[0]);
});

test("something missing: no change claimed", () => {
  assert.equal(withShade({ yieldPerKwp: 1200, monthlyShape: flat }, null, new Array(12).fill(0.6)), null);
  assert.equal(withShade({ yieldPerKwp: 1200, monthlyShape: flat }, new Array(12).fill(0.1), null), null);
  assert.equal(withShade({ yieldPerKwp: 0, monthlyShape: flat }, new Array(12).fill(0.1), new Array(12).fill(0.6)), null);
  assert.equal(withShade({ yieldPerKwp: 1200, monthlyShape: [1, 2] }, new Array(12).fill(0.1), new Array(12).fill(0.6)), null);
});

test("a level roof: the direct share is the share that is not diffuse", () => {
  const b = directShares(SKY, { tiltDeg: 0, azimuthDeg: 0 }, stepsAt(LAT, LON));
  b.forEach((v, m) => near(v, Math.round((1 - SKY.kd[m]) * 10000) / 10000, 1e-4));
});

test("pitch and facing: south gains direct sun in winter, north loses it", () => {
  const steps = stepsAt(LAT, LON);
  const level = directShares(SKY, { tiltDeg: 0, azimuthDeg: 0 }, steps);
  const south = directShares(SKY, { tiltDeg: 35, azimuthDeg: 0 }, steps);
  const north = directShares(SKY, { tiltDeg: 35, azimuthDeg: 180 }, steps);
  const east = directShares(SKY, { tiltDeg: 35, azimuthDeg: -90 }, steps);
  assert.ok(south[11] > level[11], "December, south");
  assert.ok(north[11] < level[11] / 2, "December, north");
  assert.ok(east[11] < south[11] && east[11] > north[11], "December, east between");
  for (const v of [...south, ...north, ...east]) assert.ok(v >= 0 && v < 1);
});

test("the roof's shade: sides weighted by what each would make unshaded", () => {
  const pct = roofShadePct([
    { count: 10, kwh: 1300 * 0.94, shadePct: 6 },
    { count: 10, kwh: 700, shadePct: 0 },
  ]);
  // lost 78 of 2000: 3.9%
  assert.equal(pct, 3.9);
  assert.equal(roofShadePct([{ count: 5, kwh: 1200 }]), null);
  assert.equal(roofShadePct([{ count: 5, kwh: 1200, shadePct: null }]), null);
  assert.equal(roofShadePct(null), null);
});

test("the saved monthly loss gives a fresh lookup the same shade", () => {
  const shade = [0.5, 0.3, 0.1, 0, 0, 0, 0, 0, 0.1, 0.2, 0.3, 0.5];
  const direct = directShares(SKY, { tiltDeg: 35, azimuthDeg: 0 }, stepsAt(LAT, LON));
  const loss = lossOf(shade, direct);
  const y = { yieldPerKwp: 1280, monthlyShape: [0.4, 0.6, 1, 1.3, 1.5, 1.6, 1.6, 1.5, 1.1, 0.8, 0.4, 0.2] };
  const a = withShade(y, shade, direct), b = withLoss(y, loss);
  near(a.yieldPerKwp, b.yieldPerKwp, 1e-9);
  assert.equal(a.shadePct, b.shadePct);
  assert.equal(withLoss(y, [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), null);
  assert.equal(lossOf(shade, null), null);
});

test("MRcalc rows: H averaged, Kd weighted by each year's light", () => {
  const rows = [];
  for (let m = 1; m <= 12; m++) {
    rows.push({ year: 2020, month: m, "H(h)_m": 100, Kd: 0.4 });
    rows.push({ year: 2021, month: m, "H(h)_m": 300, Kd: 0.6 });
  }
  const sky = skyFromMrcalc({ inputs: { meteo_data: { radiation_db: "PVGIS-SARAH3", year_min: 2020, year_max: 2021 } }, outputs: { monthly: rows } });
  assert.deepEqual(sky.hh, new Array(12).fill(200));
  // (100×0.4 + 300×0.6) / 400 = 0.55
  assert.deepEqual(sky.kd, new Array(12).fill(0.55));
  assert.equal(sky.db, "PVGIS-SARAH3");
  assert.equal(sky.years, "2020-2021");
  assert.ok(validSky(sky));
  // a month missing: no answer
  assert.equal(skyFromMrcalc({ outputs: { monthly: rows.filter((r) => r.month !== 7) } }), null);
  assert.equal(skyFromMrcalc({}), null);
});

test("getSky: cached per place, asks MRcalc with the diffuse split, fails loudly", async () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ year: 2020, month: i + 1, "H(h)_m": 50 + i, Kd: 0.5 }));
  const store = new Map();
  const cache = { get: async (k) => store.get(k) || null, set: async (k, v) => { store.set(k, v); } };
  const urls = [];
  const fetchImpl = async (url) => { urls.push(url); return { ok: true, json: async () => ({ outputs: { monthly: rows } }) }; };
  const a = await getSky(LAT, LON, { fetchImpl, cache });
  assert.equal(a.source, "pvgis");
  assert.match(urls[0], /MRcalc\?lat=47\.0200&lon=28\.8300&horirrad=1&d2g=1&outputformat=json/);
  const b = await getSky(LAT, LON, { fetchImpl, cache });
  assert.equal(b.source, "cache");
  assert.equal(urls.length, 1);
  assert.ok(store.has(skyKey(LAT, LON)));
  await assert.rejects(getSky(LAT, LON, { fetchImpl: async () => ({ ok: false, status: 500 }) }), /PVGIS HTTP 500/);
  await assert.rejects(getSky(LAT, LON, { fetchImpl: async () => ({ ok: true, json: async () => ({}) }) }), /Unexpected/);
  await assert.rejects(getSky(NaN, LON, { fetchImpl }), /Invalid coordinates/);
});

test("fetchSky never throws", async () => {
  assert.equal(await fetchSky(LAT, LON, async () => { throw new Error("offline"); }), null);
  assert.equal(await fetchSky(LAT, LON, async () => ({ ok: false })), null);
  const ok = await fetchSky(LAT, LON, async () => ({ ok: true, json: async () => ({ hh: SKY.hh, kd: SKY.kd, source: "cache" }) }));
  assert.deepEqual(ok, SKY);
});
