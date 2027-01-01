import { test } from "node:test";
import assert from "node:assert/strict";
import { planLayers, layoutKml, layoutDxf, dxfLines, planCrs } from "./layoutExport.js";
import { gridFor, project } from "./mdProjection.js";
import { normalizePlant } from "./plantFinance.js";
import { autoPlot, layoutFor } from "./plantLayout.js";

const SUB = { id: "s1", kind: "sub", cls: "110", classes: ["110"], name: "Olănești <1>", kv: [110], lat: 46.5, lon: 29.93, km: 3.1 };
const base = { id: "a", name: "Parc & \"Sud\"", lat: 46.52, lon: 29.9, solar: { mwp: 3, acMw: 2.5, tiltDeg: 25 }, wind: { mw: 10, turbines: 2, hubM: 120 },
  grid: { at: { lat: 46.52, lon: 29.9 }, fetched: "2027-01-01", substations: [SUB], lines: [], paths: [], choice: { kind: "sub", id: "s1", cls: "110" } } };
const pl = normalizePlant({ ...base, layout: autoPlot(normalizePlant(base)) });

test("the national grid and the UTM zones agree with PROJ to a millimetre", () => {
  // from PROJ 9 (EPSG:4026, 32635, 32634), easting and northing
  for (const [lat, lon, epsg, e, n] of [[47.0, 28.85, 4026, 234223.1217, 207032.8645], [46.4, 29.9, 4026, 315347.2645, 141333.1275], [48.3, 27.2, 4026, 110976.0754, 352160.5665],
    [45.65, 25.6, 32635, 390913.5162, 5056114.4040], [45.75, 21.2, 32634, 515556.0598, 5066290.8358]]) {
    const g = gridFor(lat, lon), [x, y] = project(lat, lon, g);
    assert.equal(g.epsg, epsg);
    assert.ok(Math.abs(x - e) < 0.001 && Math.abs(y - n) < 0.001, `${lat},${lon}: ${x} ${y}`);
  }
});

test("the files hold what the plan draws, table for table", () => {
  const r = layoutFor(pl).result;
  const n = Object.fromEntries(planLayers(pl).layers.map((l) => [l.id, l.items.length]));
  assert.equal(n.tables, r.tables.length); assert.equal(n.stations, r.stations.length); assert.equal(n.turbines, 2); assert.equal(n.grid, 1); assert.equal(n.plots, 1);
  assert.equal(planLayers(normalizePlant(base)), null);
  assert.equal(layoutKml(normalizePlant(base)), null); assert.equal(layoutDxf(normalizePlant(base)), null);
});

test("KML: longitude first, closed rings, names escaped, a straight line called one", () => {
  const k = layoutKml(pl, "en");
  assert.ok(k.includes("<name>Parc &amp; &quot;Sud&quot;</name>") && k.includes("Olănești &lt;1&gt;, 110 kV"));
  assert.ok(k.includes("Route to the grid (straight line, not a route)"));
  for (const [, ring] of k.matchAll(/<LinearRing><coordinates>([^<]+)</g)) {
    const pts = ring.split(" ");
    assert.equal(pts[0], pts.at(-1));
    const [lon, lat] = pts[0].split(",").map(Number);
    assert.ok(lon > 29 && lon < 31 && lat > 46 && lat < 47);
  }
  assert.equal((k.match(/<Folder>/g) || []).length, (k.match(/<\/Folder>/g) || []).length);
});

/** The drawing as code and value pairs. */
const pairs = (d) => { const l = d.split("\r\n"); l.pop(); assert.equal(l.length % 2, 0); return Array.from({ length: l.length / 2 }, (_, i) => [Number(l[2 * i]), l[2 * i + 1]]); };

test("DXF: ASCII pairs, every layer declared, true size in metres", () => {
  const d = layoutDxf(pl, "ro");
  assert.ok(/^[\x20-\x7e\r\n]*$/.test(d));
  const p = pairs(d);
  assert.deepEqual(p.at(-1), [0, "EOF"]);
  assert.equal(p.filter(([c, v]) => c === 0 && v === "SECTION").length, p.filter(([c, v]) => c === 0 && v === "ENDSEC").length);
  const declared = new Set(p.flatMap(([c, v], i) => (c === 0 && v === "LAYER" ? [p[i + 1][1]] : [])));
  for (const [c, v] of p) if (c === 8) assert.ok(declared.has(v), v);
  // one table's first side, measured in the drawing, is the side the plan drew
  const i = p.findIndex(([c, v], k) => c === 0 && v === "VERTEX" && p[k + 1][1] === "VM_TABLES");
  const pt = (k) => [Number(p[k + 2][1]), Number(p[k + 3][1])];
  const [a, b] = [pt(i), pt(i + 5)];
  const [A, B] = layoutFor(pl).result.tables[0].corners;
  const real = Math.hypot((A[0] - B[0]) * 111170, (A[1] - B[1]) * 111320 * Math.cos((A[0] * Math.PI) / 180));
  assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - real) < real * 0.005, `${Math.hypot(a[0] - b[0], a[1] - b[1])} vs ${real}`);
});

test("DXF text: Latin without marks, other alphabets as codes that are never cut", () => {
  assert.deepEqual(dxfLines("Măsurați terenul înaintea"), ["Masurati terenul inaintea"]);
  assert.deepEqual(dxfLines("й"), ["\\U+0439"]);
  const long = dxfLines("Ориентировочный план из VoltMira. До работ измерьте участок. ".repeat(3));
  assert.ok(long.length > 1);
  for (const l of long) { assert.ok(l.length <= 240); assert.ok(!/\\(?!U\+[0-9A-F]{4})/.test(l), l); }
  assert.deepEqual(dxfLines(""), [""]);
});

test("a site in Romania is drawn in its UTM zone", () => {
  assert.equal(planCrs(pl).id, "MOLDREF99");
  assert.equal(planCrs({ layout: { plots: [[[44.4, 26.1]]] } }).name, "WGS 84 / UTM 35N");
});
