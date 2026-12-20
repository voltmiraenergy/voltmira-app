import { test } from "node:test";
import assert from "node:assert/strict";
import { roofPlanData, roofPlanHtml, roofPlanSvg, HOOK_SPACING_M, panelsWord } from "./roofPlanDoc.js";
import { roofFromOutline } from "./roofShapes.js";
import { fitSidesFor, limitPanels, unproject } from "./roofLayout.js";
import { railLengthM, clampCount } from "./mountingEstimate.js";
import { roofStrings } from "./roofStrings.js";
import { findPanel, INVERTERS } from "./supplierCatalog.js";

const LAT = 47.02, LON = 28.83;
const ll = (xy) => unproject(xy, LAT, LON);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const PANEL = findPanel("longi-hi-mo6-435");
const DEYE = INVERTERS.find((i) => i.id === "deye-sun6k-sg04lp3");
const GEAR = { panel: PANEL, inverter: DEYE, inverters: 1, market: "MD" };

// a 14 x 9 m gable house, ridge east-west, a chimney on the south side, a tree to the south-east, the electrical points
// and two cable routes: everything the plan draws
function house(extra = {}) {
  const roof = roofFromOutline("gable", ll(rect(0, 0, 14, 9)), { pitch: 35 });
  const planes = roof.sides.map((s, k) => ({ id: "p" + k, ...s, roofType: "tile", group: "g1", shape: "gable" }));
  return {
    planes,
    obstacles: [
      { id: "o1", kind: "chimney", heightM: 1.2, polygon: ll(rect(3, 1.5, 3.6, 2.1)) },
      { id: "t1", kind: "tree", heightM: 8, polygon: ll(rect(18, -10, 22, -6)) },
    ],
    markers: [
      { id: "m1", type: "inverter", lat: ll([[-1, 4]])[0][0], lon: ll([[-1, 4]])[0][1] },
      { id: "m2", type: "meter", lat: ll([[-6, 4]])[0][0], lon: ll([[-6, 4]])[0][1] },
    ],
    cables: [
      { id: "c1", kind: "dc", dropM: 4, path: ll([[2, 2], [0, 2], [-1, 4]]) },
      { id: "c2", kind: "ac", dropM: 0, path: ll([[-1, 4], [-6, 4]]) },
    ],
    layout: { panelId: PANEL.id, fillCount: 16 },
    status: "satellite",
    ...extra,
  };
}

test("the plan places the same panels the designer does: fitSidesFor, then the saved count", () => {
  const sd = house();
  const d = roofPlanData(sd, GEAR);
  const same = limitPanels(fitSidesFor(sd, PANEL.dimensionsMm), 16);
  assert.equal(d.count, 16);
  assert.deepEqual(d.fits.map((f) => f.panels.length), same.map((f) => f.panels.length));
  assert.equal(d.kw, Math.round(16 * PANEL.watt / 10) / 100);
});

test("the strings are the designer's strings, for the quote's inverter", () => {
  const sd = house();
  const d = roofPlanData(sd, GEAR);
  const same = roofStrings(d.fits, GEAR);
  assert.deepEqual(d.wiring.strings.map((s) => [s.mppt, s.n]), same.strings.map((s) => [s.mppt, s.n]));
  assert.equal(d.wiring.strings.reduce((n, s) => n + s.n, 0) + d.wiring.leftover.length, 16);
});

test("parts: rail and clamps from mountingEstimate, a hook every 1.2 m of rail plus one, cable from the routes", () => {
  const d = roofPlanData(house(), GEAR);
  const rows = d.fits.flatMap((f) => f.rows.filter((r) => r.count > 0));
  assert.equal(d.parts.railM, railLengthM(rows));
  assert.equal(d.parts.endClamps, clampCount(rows).end);
  assert.equal(d.parts.midClamps, clampCount(rows).mid);
  assert.equal(d.parts.hooks, rows.reduce((s, r) => s + 2 * (Math.ceil(r.lengthM / HOOK_SPACING_M) + 1), 0));
  assert.equal(d.parts.rackRows, 0);
  // the DC route: 2 m + about 2.24 m on the map, 4 m down the wall, two wires for every string
  const n = d.wiring.strings.length;
  assert.ok(Math.abs(d.parts.dcM - (2 + Math.hypot(1, 2) + 4) * 2 * n) < 0.05);
  assert.ok(Math.abs(d.parts.acM - 5) < 0.05);
});

test("a flat roof on racks has no roof hooks and counts its rows of racks", () => {
  const sd = house({ planes: [{ id: "f", polygon: ll(rect(0, 0, 14, 9)), tiltDeg: 15, azimuthDeg: 0, roofType: "flat" }], layout: { panelId: PANEL.id, fillCount: 0 } });
  const d = roofPlanData(sd, GEAR);
  assert.ok(d.count > 0);
  assert.equal(d.parts.hooks, 0);
  assert.ok(d.parts.rackRows > 0);
  assert.ok(roofPlanHtml(sd, { ...GEAR, lang: "en" }).includes("racks at 15°"));
});

test("the drawing is to scale with a north arrow and a scale bar, and labels every panel by string and place", () => {
  const sd = house();
  const d = roofPlanData(sd, GEAR);
  const svg = roofPlanSvg(d, sd, { lang: "en" });
  assert.match(svg, /^<svg [^>]*viewBox="0 0 1000 700"/);
  assert.ok(svg.includes(">N</text>"));
  assert.match(svg, />(1|2|5|10|20) m<\/text>/);
  for (const s of d.wiring.strings) for (let k = 1; k <= s.n; k++) assert.ok(svg.includes(`>${s.no}-${k}</text>`), `${s.no}-${k}`);
  // the chimney with its height, the tree, the inverter and meter boxes, both cables with their map lengths
  assert.ok(svg.includes("Chimney 1.2 m"));
  assert.ok(svg.includes("Tree 8.0 m"));
  assert.ok(svg.includes(">INV</text>") && svg.includes(">C</text>"));
  assert.ok(svg.includes("4.2 m") && svg.includes("5.0 m"));
  // the two sides of the gable share the ridge: it is labelled once
  const ridgeLabels = svg.match(/>14\.00<\/text>/g) || [];
  assert.equal(ridgeLabels.length, 3);
});

test("edge lengths are on the slope; a measured edge is bold", () => {
  const sd = house();
  sd.planes[0].edgesMeasured = [true];
  const svg = roofPlanSvg(roofPlanData(sd, GEAR), sd, { lang: "en" });
  // the eaves run 14 m; the gable ends 4.5 m across on the plan are 4.5 / cos 35 = 5.49 m down the slope
  assert.ok(svg.includes(">5.49</text>"));
  assert.match(svg, /font-weight="800"[^>]*>14\.00<\/text>/);
});

test("the document: two A4 landscape pages, the satellite mark, the tables, no prices, no em dashes or middle dots", () => {
  for (const lang of ["en", "ro", "ru"]) {
    const html = roofPlanHtml(house(), { ...GEAR, inverterName: "Deye SUN-6K", lang, title: "Casa Popescu", address: "str. Florilor 12, Chișinău", company: "Solar Test SRL", date: "19.12.2026" });
    assert.match(html, /@page\{size:A4 landscape/);
    assert.equal((html.match(/<section class="page/g) || []).length, 2);
    assert.ok(!/[—·]/.test(html.replace(/кВт·ч/g, "")), lang + ": em dash or middle dot");
    assert.ok(!/lei|€|EUR|MDL/.test(html), lang + ": a price");
    assert.ok(html.includes("Casa Popescu") && html.includes("Solar Test SRL"));
    assert.ok(html.includes("VoltMira Studio"));
  }
  const en = roofPlanHtml(house(), { ...GEAR, inverterName: "Deye SUN-6K", lang: "en" });
  assert.ok(en.includes("Designed from satellite imagery"));
  assert.ok(en.includes("Deye SUN-6K. A string holds 6 to 17 of these panels, sized for -25 °C mornings and 71 °C cells."));
  assert.ok(en.includes("Roof hooks, about"));
  assert.ok(en.includes("Cable routes"));
});

test("verified on site, with its date", () => {
  const en = roofPlanHtml(house({ status: "verified", verifiedAt: "2026-12-18" }), { ...GEAR, lang: "en" });
  assert.ok(en.includes("Verified on site, 2026-12-18."));
  assert.ok(!en.includes("Designed from satellite imagery"));
});

test("a plan that differs from the quote says so; one that matches does not", () => {
  assert.ok(roofPlanHtml(house(), { ...GEAR, lang: "en", quoteModules: 14 }).includes("This plan shows 16 panels; the quote has 14."));
  assert.ok(!roofPlanHtml(house(), { ...GEAR, lang: "en", quoteModules: 16 }).includes("the quote has"));
});

test("no inverter in the quote, a panel with no data, or a pair that cannot work: said plainly, never a made-up table", () => {
  assert.ok(roofPlanHtml(house(), { ...GEAR, inverter: null, lang: "en" }).includes("The quote has no inverter"));
  assert.ok(roofPlanHtml(house(), { ...GEAR, panel: { ...PANEL, voc: 0 }, lang: "en" }).includes("no electrical data"));
  const tiny = { ...DEYE, id: "tiny", maxDcV: 60, minMpptV: 50, trackers: undefined };
  assert.ok(roofPlanHtml(house(), { ...GEAR, inverter: tiny, lang: "en" }).includes("do not work together"));
});

test("the energy lost to shade, once the designer counted it into the quote; else the plan says it is not counted yet", () => {
  const counted = roofPlanHtml(house({ sides: [{ id: "p0", count: 10, kwh: 5000, shadePct: 4 }, { id: "p1", count: 6, kwh: 1500, shadePct: 0 }] }), { ...GEAR, lang: "en" });
  // 5000 / 0.96 = 5208.3 unshaded with 1500: 6500 of 6708.3, 3.1% lost
  assert.ok(counted.includes("Energy lost to shade</dt><dd>3.1%"));
  assert.ok(counted.includes("production counts it."));
  const notYet = roofPlanHtml(house(), { ...GEAR, lang: "en" });
  assert.ok(!notYet.includes("Energy lost to shade"));
  assert.ok(notYet.includes("does not count it yet"), "the house's chimney and tree shade it, and nothing was counted");
});

test("names and addresses are escaped", () => {
  const html = roofPlanHtml(house(), { ...GEAR, lang: "en", title: "<script>x</script>", company: "A & B" });
  assert.ok(!html.includes("<script>x"));
  assert.ok(html.includes("&lt;script&gt;") && html.includes("A &amp; B"));
});

test("no roof drawn: a short page that says so", () => {
  const html = roofPlanHtml({ planes: [] }, { lang: "en" });
  assert.ok(html.includes("No roof has been drawn"));
  assert.deepEqual(roofPlanData(null), { empty: true });
});

test("panel counts read right in each language", () => {
  assert.deepEqual([1, 12, 19, 20, 22, 100, 101, 120].map((n) => panelsWord(n, "ro")), ["1 panou", "12 panouri", "19 panouri", "20 de panouri", "22 de panouri", "100 de panouri", "101 panouri", "120 de panouri"]);
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 25].map((n) => panelsWord(n, "ru")), ["1 панель", "2 панели", "5 панелей", "11 панелей", "12 панелей", "21 панель", "22 панели", "25 панелей"]);
  assert.deepEqual([1, 16].map((n) => panelsWord(n, "en")), ["1 panel", "16 panels"]);
});
