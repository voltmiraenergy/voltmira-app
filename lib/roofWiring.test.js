// lib/roofWiring.test.js: one set of strings for the roof designer, the roof plan, the design-check card, the single-line
// diagram and the offer; strings moved by hand kept only while they fit the panels, and checked like the automatic ones.
//
// Run: node --test lib/roofWiring.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { wiringGear, placedFits, stringsFor, roofWiring, wiringSummary, roofSummaryFor, roofCountFor, quotePanels, autoRoofCount, roofForCount } from "./roofWiring.js";
import { designCheck, designCheckRows, stringInputs } from "./designCheck.js";
import { roofPlanData } from "./roofPlanDoc.js";
import { savedWiring, movePanels, setStringInput, wiringKey, roofStrings } from "./roofStrings.js";
import { roofFromOutline } from "./roofShapes.js";
import { unproject, fitSidesFor, capSide } from "./roofLayout.js";
import { PANELS } from "./supplierCatalog.js";

const LAT = 47.02, LON = 28.83;
const ll = (xy) => unproject(xy, LAT, LON);
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// equipment from the register (engine/equipment), as an installer writes it in the bill of materials
const JINKO = (qty) => ({ kind: "panel", brand: "Jinko Solar", model: "JKM435N-54HL4R", spec: "435 W", qty });
const DEYE6 = (qty = 1) => ({ kind: "inverter", brand: "Deye", model: "SUN-6K-SG04LP3-EU", spec: "6 kW hybrid", qty });
const SHAPE = PANELS[0];

// a 9 x 13 m gable house: two sides facing opposite ways, panels on both
function house(fillCount = 0, extra = {}) {
  const roof = roofFromOutline("gable", ll(rect(0, 0, 9, 13)), { pitch: 30 });
  const planes = roof.sides.map((s, k) => ({ id: "p" + k, ...s, roofType: "tile", group: "g1", shape: "gable", tiltSource: "measured" }));
  return { planes, obstacles: [], markers: [], layout: { panelId: SHAPE.id, fillCount }, ...extra };
}
const sig = (mppts) => mppts.map((m) => [m.label, m.numbers, m.lengths]);
// a roof with the sides' limits the automatic design chose (none: as it is)
const withCaps = (sd, caps) => ({ ...sd, planes: sd.planes.map((pl) => (caps && caps[pl.id] != null ? { ...pl, maxPanels: caps[pl.id] } : pl)) });

test("the designer, the roof plan, the design-check card and the diagram show the same strings", () => {
  const base = placedFits(house(), SHAPE);
  const n = base.reduce((s, f) => s + f.panels.length, 0);
  // as many panels in the quote as fit, so the counts agree
  const sd = house(Math.min(n, 24));
  const bom = [JINKO(Math.min(n, 24)), DEYE6()];
  const kw = (Math.min(n, 24) * 435) / 1000;
  const gear = wiringGear({ bom, kw, market: "MD", panelId: SHAPE.id });
  assert.deepEqual(gear.source, { panel: "register", inverter: "register" });

  // the designer: the panels placed, then the strings
  const fits = placedFits(sd, gear.shape);
  const designer = stringsFor(fits, sd.wiring, gear);
  assert.ok(designer.mppts.length >= 1 && !designer.error);
  // the roof plan
  const plan = roofPlanData(sd, { panel: gear.panel, shape: gear.shape, inverter: gear.inverter, inverters: gear.inverters, market: "MD" }).wiring;
  // the card and the diagram (both read stringInputs of designCheck with the roof)
  const roof = roofSummaryFor(sd, { bom, kw, market: "MD" });
  const d = designCheck({ bom, kw, market: "MD", roof });
  const inputs = stringInputs(d);

  assert.deepEqual(sig(plan.mppts), sig(designer.mppts));
  assert.deepEqual(inputs.map((r) => [r.label, r.numbers, r.lengths]), sig(designer.mppts));
  assert.equal(d.strings, designer.strings.length);
  assert.equal(d.roofCount, Math.min(n, 24));
  assert.equal(d.perString, Math.max(...designer.strings.map((s) => s.n)));
  // the offer freezes the same summary
  assert.deepEqual(wiringSummary(roofWiring(sd, gear), gear), roof);
});

test("with no roof drawn the checks are what they always were: an even split of the quote's panels", () => {
  const bom = [JINKO(14), DEYE6()];
  const plain = designCheck({ bom, kw: 6.09, market: "MD" });
  const none = designCheck({ bom, kw: 6.09, market: "MD", roof: roofSummaryFor({}, { bom, kw: 6.09, market: "MD" }) });
  assert.equal(none.roof, null);
  assert.deepEqual(stringInputs(none), stringInputs(plain));
  assert.deepEqual(designCheckRows(none, { lang: "en" }), designCheckRows(plain, { lang: "en" }));
  // no inverter in the quote: no strings on the roof either
  assert.equal(roofSummaryFor(house(10), { bom: [JINKO(10)], kw: 4.35, market: "MD" }), null);
});

test("strings moved by hand are kept while the panels are the same, and dropped when they change", () => {
  const sd = house(20);
  const bom = [JINKO(20), DEYE6()];
  const gear = wiringGear({ bom, kw: 8.7, market: "MD", panelId: SHAPE.id });
  const fits = placedFits(sd, gear.shape);
  const auto = stringsFor(fits, null, gear);
  const saved = savedWiring(auto, fits);
  assert.equal(saved.key, wiringKey(fits));
  // the last panel of S1 goes to a new string
  const moved = saved.strings[0].panels.at(-1);
  const next = movePanels(saved, [moved], "new", { labels: ["A", "B"] });
  const hand = stringsFor(fits, next, gear);
  assert.equal(hand.hand, true);
  assert.equal(hand.strings.length, auto.strings.length + 1);
  assert.equal(hand.strings[0].n, auto.strings[0].n - 1);
  assert.deepEqual(hand.strings.at(-1).panels.map((p) => `${p.side}:${p.i}`), [moved]);
  // one panel alone is shorter than any string may be
  assert.equal(hand.strings.at(-1).ok, false);

  // the same strings on the roof as saved: the roof plan reads them from site_design.wiring
  const plan = roofPlanData({ ...sd, wiring: next }, { panel: gear.panel, shape: gear.shape, inverter: gear.inverter, inverters: gear.inverters, market: "MD" }).wiring;
  assert.equal(plan.hand, true);
  assert.deepEqual(sig(plan.mppts), sig(hand.mppts));

  // two panels fewer on the roof: the strings set by hand no longer fit, the automatic ones return, and it is said
  const fewer = placedFits(house(18), gear.shape);
  const back = stringsFor(fewer, next, gear);
  assert.equal(back.hand, undefined);
  assert.equal(back.dropped, true);
  // no inverter to plan on: nothing planned, and the strings set by hand are not thrown away for it
  const noInv = stringsFor(fits, next, { ...gear, inverter: null });
  assert.equal(noInv.error, "no_inverter");
  assert.equal(noInv.dropped, undefined);
});

test("strings set by hand are checked like the automatic ones: length, parallel strings, the cold voltage", () => {
  const sd = house(20);
  const bom = [JINKO(20), DEYE6()];
  const gear = wiringGear({ bom, kw: 8.7, market: "MD", panelId: SHAPE.id });
  const fits = placedFits(sd, gear.shape);
  const all = fits.flatMap((f) => f.panels.map((_, i) => `${f.id}:${i}`));
  // every panel on one string: longer than the inverter takes on the coldest morning
  const one = stringsFor(fits, { key: wiringKey(fits), strings: [{ no: 1, mppt: "A", panels: all }] }, gear);
  assert.ok(20 > one.range.max, "the fixture must be longer than the longest string allowed");
  assert.equal(one.strings[0].ok, false);
  assert.equal(one.mppts[0].ok, false);
  const d = designCheck({ bom, kw: 8.7, market: "MD", roof: wiringSummary({ wiring: one, count: 20 }, gear) });
  assert.equal(d.vWarn, true);
  assert.equal(designCheckRows(d, { lang: "en" }).find((r) => /String voltage when cold/.test(r.label)).ok, false);

  // two strings of different lengths on one input
  const uneven = stringsFor(fits, { key: wiringKey(fits), strings: [{ no: 1, mppt: "A", panels: all.slice(0, 11) }, { no: 2, mppt: "A", panels: all.slice(11, 20) }] }, gear);
  assert.equal(uneven.mppts[0].uneven, true);
  assert.equal(uneven.mppts[0].ok, false);
  const du = designCheck({ bom, kw: 8.7, market: "MD", roof: wiringSummary({ wiring: uneven, count: 20 }, gear) });
  assert.deepEqual(du.unevenInputs, ["A"]);
  assert.equal(stringInputs(du)[0].even, false);
  assert.equal(stringInputs(du)[0].ok, false);
  const validated = designCheckRows(du, { lang: "en" }).find((r) => /Validated string design/.test(r.label));
  assert.equal(validated.ok, false);
  assert.match(validated.warn, /different lengths/);

  // an input this inverter does not have: the strings set by hand do not fit it
  assert.equal(stringsFor(fits, { key: wiringKey(fits), strings: [{ no: 1, mppt: "C", panels: all.slice(0, 10) }] }, gear).dropped, true);
  // a panel named twice
  assert.equal(stringsFor(fits, { key: wiringKey(fits), strings: [{ no: 1, mppt: "A", panels: [all[0], all[0]] }] }, gear).dropped, true);
});

test("the roof's own rows come last, so the offer page's reads by place stay right", () => {
  const sd = house(18);
  const bom = [JINKO(20), DEYE6()];
  const roof = roofSummaryFor(sd, { bom, kw: 8.7, market: "MD" });
  assert.equal(roof.count, 18);
  const d = designCheck({ bom, kw: 8.7, battKwh: 10, consKwh: 4000, market: "MD", roof });
  const rows = designCheckRows(d, { lang: "en", battKwh: 10 });
  // app/p/[code]/OfferView.jsx: the battery row at 2, one later with the string window
  assert.match(rows[2 + (d.stringRangeInfo ? 1 : 0)].label, /Battery/);
  const last = rows.at(-1);
  assert.equal(last.label, "Panels on the roof");
  assert.equal(last.value, "18 / 20");
  assert.equal(last.ok, false);
});

test("moving by hand: a new string on a free input, panels left on no string, numbers closed up", () => {
  const saved = { key: "k", strings: [{ no: 1, mppt: "A", panels: ["a:0", "a:1", "a:2"] }, { no: 2, mppt: "A", panels: ["a:3"] }] };
  const n = movePanels(saved, ["a:3"], "new", { labels: ["A", "B"] });
  assert.deepEqual(n.strings.map((s) => [s.no, s.mppt, s.panels]), [[1, "A", ["a:0", "a:1", "a:2"]], [2, "B", ["a:3"]]]);
  const off = movePanels(saved, ["a:3"], null, { labels: ["A", "B"] });
  assert.deepEqual(off.strings.map((s) => [s.no, s.panels.length]), [[1, 3]]);
  const into = movePanels(saved, ["a:0"], 2, { labels: ["A"] });
  assert.deepEqual(into.strings.map((s) => s.panels), [["a:1", "a:2"], ["a:3", "a:0"]]);
  assert.deepEqual(setStringInput(saved, 2, "B").strings.map((s) => s.mppt), ["A", "B"]);
  // nothing picked: nothing changes
  assert.equal(movePanels(saved, [], 1), saved);
});

test("a roof set to follow the quote holds the quote's panels everywhere, so a changed quote never leaves it behind", () => {
  const all = placedFits(house(), SHAPE).reduce((s, f) => s + f.panels.length, 0);
  assert.ok(all > 20, "the sample roof holds more than 20 panels");
  const target = house(10, { layout: { panelId: SHAPE.id, fill: "target", fillCount: 10 } });
  // the quote now sells 20: the roof follows, the card, the plan and the offer count 20
  assert.equal(roofCountFor(target, [JINKO(20), DEYE6()]), 20);
  const roof = roofSummaryFor(target, { bom: [JINKO(20), DEYE6()], kw: 8.7, market: "MD" });
  assert.equal(roof.count, 20);
  assert.equal(roof.capacity, all);
  const plan = roofPlanData(target, { shape: SHAPE, panel: SHAPE, count: roofCountFor(target, [JINKO(20)]) });
  assert.equal(plan.count, 20);
  const d = designCheck({ bom: [JINKO(20), DEYE6()], kw: 8.7, market: "MD", roof });
  assert.ok(!designCheckRows(d, { lang: "en" }).some((r) => r.fix === "roof"), "no roof row when the roof follows the quote");
  // a count set by hand stays; "fill the roof" places every panel that fits; no quote, the saved count
  assert.equal(roofCountFor(house(7, { layout: { fill: "own", fillCount: 7 } }), [JINKO(20)]), 7);
  assert.equal(roofCountFor(house(0, { layout: { fill: "roof", fillCount: 0 } }), [JINKO(20)]), undefined);
  assert.equal(roofCountFor(house(12, { layout: { fill: "target", fillCount: 12 } }), []), 12);
  assert.equal(quotePanels([{ kind: "inverter", qty: 1 }, JINKO(18)]), 18);
});

test("a roof and a quote that disagree: the row says which case it is and offers the roof design", () => {
  const all = placedFits(house(), SHAPE).reduce((s, f) => s + f.panels.length, 0);
  const bom = (n) => [JINKO(n), DEYE6(2)];
  // the roof is full and the quote sells more than fit
  const full = roofSummaryFor(house(0, { layout: { panelId: SHAPE.id, fill: "roof" } }), { bom: bom(all + 6), kw: 20, market: "MD" });
  const rFull = designCheckRows(designCheck({ bom: bom(all + 6), kw: 20, market: "MD", roof: full }), { lang: "en" }).find((r) => r.fix === "roof");
  assert.equal(rFull.value, `${all} / ${all + 6}`);
  assert.match(rFull.warn, new RegExp(`only ${all} fit on the roof as drawn`));
  // the roof is set to fewer than it could hold
  const set = roofSummaryFor(house(8, { layout: { panelId: SHAPE.id, fill: "own", fillCount: 8 } }), { bom: bom(14), kw: 6, market: "MD" });
  const rSet = designCheckRows(designCheck({ bom: bom(14), kw: 6, market: "MD", roof: set }), { lang: "ro" }).find((r) => r.fix === "roof");
  assert.equal(rSet.value, "8 / 14");
  assert.match(rSet.warn, /acoperișul e setat la 8: în proiectarea acoperișului, așază cele 14/);
  // set to fewer than it holds, and it still holds fewer than the quote: never told to place what cannot fit
  const short = roofSummaryFor(house(8, { layout: { panelId: SHAPE.id, fill: "own", fillCount: 8 } }), { bom: bom(all + 6), kw: 20, market: "MD" });
  const rShort = designCheckRows(designCheck({ bom: bom(all + 6), kw: 20, market: "MD", roof: short }), { lang: "en" }).find((r) => r.fix === "roof");
  assert.match(rShort.warn, new RegExp(`set to 8 and holds at most ${all}`));
});

// 2026-12-20: the roof designed on its own (the designer's "Design it for me")
test("the automatic design takes the quote's panels when they fit and all wire, else the most that do", () => {
  const sd = house();
  const fits = placedFits({ ...sd, layout: { ...sd.layout, fillCount: 0, pack: "best" } }, SHAPE);
  const cap = fits.reduce((s, f) => s + f.panels.length, 0);
  const gear = wiringGear({ bom: [JINKO(20), DEYE6()], kw: 8.7, market: "MD", panelId: SHAPE.id });
  const g = { panel: gear.panel, inverter: gear.inverter, inverters: gear.inverters, market: "MD" };
  const twenty = autoRoofCount(fits, 20, g);
  assert.deepEqual([twenty.count, twenty.wanted, twenty.wired], [20, 20, true]);
  assert.equal(twenty.capacity, cap);
  // more than the roof holds: as many as fit, and the most of those that wire
  const lots = autoRoofCount(fits, cap + 10, g);
  assert.ok(lots.count <= cap && lots.capacity === cap);
  if (lots.wired) {
    const w = stringsFor(placedFits(withCaps({ ...sd, layout: { ...sd.layout, pack: "best" } }, lots.caps), SHAPE, lots.count), null, g);
    assert.equal(w.leftover.length, 0, "no panel left on no string");
  }
  // nothing to plan strings on: the count stands, the wiring is said to be unchecked
  const noInv = autoRoofCount(fits, 12, { panel: gear.panel, inverter: null });
  assert.deepEqual([noInv.count, noInv.wired], [12, null]);
});

test("the automatic design never leaves a panel unwired: a count no string plan can take comes down to one that can", () => {
  const sd = house();
  const fits = placedFits({ ...sd, layout: { ...sd.layout, fillCount: 0, pack: "best" } }, SHAPE);
  const gear = wiringGear({ bom: [JINKO(20), DEYE6()], kw: 8.7, market: "MD", panelId: SHAPE.id });
  const g = { panel: gear.panel, inverter: gear.inverter, inverters: gear.inverters, market: "MD" };
  const cap = fits.reduce((s, f) => s + f.panels.length, 0);
  for (let n = 1; n <= Math.min(cap, 40); n++) {
    const r = autoRoofCount(fits, n, g);
    assert.ok(r.count <= n);
    if (r.wired) {
      // the sides as the plan leaves them (plane.maxPanels), as the designer saves them
      const w = stringsFor(placedFits(withCaps({ ...sd, layout: { ...sd.layout, pack: "best" } }, r.caps), SHAPE, r.count), null, g);
      assert.equal(w.leftover.length, 0, `n=${n}: ${r.count} placed, all wired`);
      assert.equal(w.strings.reduce((t, st) => t + st.n, 0), r.count, `n=${n}: every panel on a string`);
    }
  }
});

// 2026-12-20, the screenshot's quote: Phono Solar Draco N 460 W on Sungrow SH10RT-20 (input A takes one string, input B two),
// on a 16 x 10 m hip roof: south and north 20 places each, east and west triangles 6 each
const PHONO = (qty) => ({ kind: "panel", brand: "Phono Solar", model: "PS460L8GF-16/QNH", spec: "460 W", qty });
const SH10 = (qty = 1) => ({ kind: "inverter", brand: "Sungrow", model: "SH10RT-20", spec: "10 kW hybrid", qty });
const PHONO_SHAPE = PANELS.find((p) => p.id === "phono-ps460-qmh");
const turn = (pts, deg) => { const r = (deg * Math.PI) / 180; return pts.map(([x, y]) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]); };
function hip() {
  const roof = roofFromOutline("hip", ll(turn(rect(0, 0, 16, 10), 12)), { pitch: 30 });
  const planes = roof.sides.map((s, k) => ({ id: "h" + k, ...s, roofType: "metalTile", group: "g1", shape: "hip", tiltSource: "measured" }));
  return { planes, obstacles: [], markers: [], layout: { panelId: PHONO_SHAPE.id, orientation: "auto", setbackCm: 30, pack: "best" } };
}
const gearFor = (n, inv) => {
  const gear = wiringGear({ bom: [PHONO(n), SH10(inv)], kw: n * 0.46, market: "MD", panelId: PHONO_SHAPE.id });
  return { panel: gear.panel, inverter: gear.inverter, inverters: gear.inverters, market: "MD", shape: gear.shape };
};

test("strings: the input that takes the most strings goes to the biggest facing when input A alone would leave panels over", () => {
  const g = gearFor(42, 1);
  const cell = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const side = (id, n, az) => ({ id, panels: Array.from({ length: n }, () => cell), rows: [{ count: n }], azimuthDeg: az, tiltDeg: 30 });
  // 30 south: input A (one string of 24 at most) would leave 6 over; input B takes two strings of 15
  const w = roofStrings([side("s", 30, 0), side("n", 12, 180)], g);
  assert.equal(w.leftover.length, 0);
  assert.ok(w.mppts.every((m) => m.ok && !m.mixed));
  const south = w.mppts.find((m) => m.sides.includes("s"));
  assert.deepEqual([south.label, south.strings, south.perString], ["B", 2, 15]);
  // numbered from input A, as a crew reads the inverter
  assert.deepEqual(w.mppts.map((m) => m.label), ["A", "B"]);
  assert.deepEqual(w.strings.map((st) => st.no), [1, 2, 3]);
  // a plan that already wires every panel is kept as it was
  const easy = roofStrings([side("s", 20, 0), side("n", 12, 180)], g);
  assert.deepEqual(easy.mppts.map((m) => [m.label, m.sides[0], m.strings]), [["A", "s", 1], ["B", "n", 1]]);
});

test("a side's own limit: at most that many panels, the rest free; 0 leaves it empty", () => {
  const sd = hip();
  const fits = fitSidesFor(sd, PHONO_SHAPE.dimensionsMm);
  const south = fits.find((f) => Math.abs(f.azimuthDeg) < 45);
  assert.equal(south.panels.length, 20);
  const cut = capSide(south, 12);
  assert.deepEqual([cut.panels.length, cut.spare.length, cut.cap], [12, 8, 12]);
  assert.equal(cut.rows.reduce((t, r) => t + r.count, 0), 12, "rails only under the panels kept");
  const none = capSide(south, 0);
  assert.deepEqual([none.panels.length, none.rows.length, none.spare.length], [0, 0, 20]);
  assert.equal(capSide(south, 25), south, "a limit above what fits changes nothing");
  assert.equal(capSide(south, -1), south);
  assert.equal(capSide(south, 2.5), south);
  // saved on the side (plane.maxPanels): every reader of the roof sees it
  const capped = { ...sd, planes: sd.planes.map((pl) => (pl.id === south.id ? { ...pl, maxPanels: 12 } : pl)) };
  assert.equal(fitSidesFor(capped, PHONO_SHAPE.dimensionsMm).find((f) => f.id === south.id).panels.length, 12);
  const rw = roofWiring(capped, gearFor(40, 1), {});
  assert.equal(rw.fits.find((f) => f.id === south.id).panels.length, 12);
  assert.ok(rw.capacity >= 52, "the places left free still count as room on the roof");
});

test("the automatic design on the screenshot's hip roof: 40 panels on south and north, every one wired, no string across two facings", () => {
  const sd = hip();
  const fits = fitSidesFor(sd, PHONO_SHAPE.dimensionsMm);
  for (const inv of [1, 2]) {
    const g = gearFor(45, inv);
    const r = autoRoofCount(fits, 45, g);
    // before: the sides nearest south first put 6 on each triangle, which make no string (at least 8), and the count fell to 20
    assert.deepEqual([r.count, r.wanted, r.wired, r.min], [40, 45, true, 8], `${inv} inverter(s)`);
    const tri = fits.filter((f) => f.panels.length === 6).map((f) => f.id).sort();
    assert.deepEqual(Object.keys(r.caps).sort(), tri);
    assert.ok(tri.every((id) => r.caps[id] === 0));
    assert.deepEqual(r.empty.map((e) => [e.n, e.small]), [[6, true], [6, true]]);
    const w = stringsFor(placedFits(withCaps(sd, r.caps), PHONO_SHAPE, r.count), null, g);
    assert.equal(w.leftover.length, 0);
    assert.ok(w.mppts.every((m) => m.ok && !m.mixed && m.sides.length === 1), "each input one facing");
    assert.equal(w.strings.reduce((t, st) => t + st.n, 0), 40);
  }
  // fewer wanted than south holds: south only, the sides nearest south first, no limit needed
  const few = autoRoofCount(fits, 18, gearFor(18, 1));
  assert.deepEqual([few.count, few.wired, few.caps], [18, true, null]);
  // 30 wanted: south full and 10 on north (6 on each triangle would make no string)
  const thirty = autoRoofCount(fits, 30, gearFor(30, 1));
  assert.equal(thirty.count, 30);
  const north = fits.find((f) => Math.abs(f.azimuthDeg) > 135);
  assert.equal(thirty.caps[north.id], 10);
});

test("a roof set to a new count from the design checks is planned again when the plain fill would leave panels unwired", () => {
  const sd = { ...hip(), layout: { ...hip().layout, fill: "roof" } };
  const bom = [PHONO(30), SH10(1)];
  const next = roofForCount(sd, { bom, kw: 13.8, market: "MD" }, 30);
  assert.deepEqual([next.layout.fill, next.layout.fillCount], ["target", 30]);
  const capped = next.planes.filter((pl) => pl.maxPanels != null);
  assert.ok(capped.length >= 2, "the triangles left empty, north cut to what wires");
  const roof = roofSummaryFor(next, { bom, kw: 13.8, market: "MD" });
  assert.deepEqual([roof.count, roof.leftover], [30, 0]);
  assert.ok(roof.mppts.every((m) => !m.mixed));
  // a count the plain fill already wires keeps the sides as they are
  const plain = roofForCount(sd, { bom: [PHONO(20), SH10(1)], kw: 9.2, market: "MD" }, 20);
  assert.equal(plain.planes, sd.planes);
  assert.equal(roofForCount(null, { bom }, 30), null);
});
