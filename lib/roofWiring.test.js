// lib/roofWiring.test.js: one set of strings for the roof designer, the roof plan, the design-check card, the single-line
// diagram and the offer; strings moved by hand kept only while they fit the panels, and checked like the automatic ones.
//
// Run: node --test lib/roofWiring.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { wiringGear, placedFits, stringsFor, roofWiring, wiringSummary, roofSummaryFor, roofCountFor, quotePanels } from "./roofWiring.js";
import { designCheck, designCheckRows, stringInputs } from "./designCheck.js";
import { roofPlanData } from "./roofPlanDoc.js";
import { savedWiring, movePanels, setStringInput, wiringKey } from "./roofStrings.js";
import { roofFromOutline } from "./roofShapes.js";
import { unproject } from "./roofLayout.js";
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
