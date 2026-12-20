// lib/clarify.js: which questions about the home are worth asking, one at a time. An ordinary home offer asks two or three; nothing technical
// is ever asked; the order follows the impact; what a document, a saved property or an earlier answer gave is not asked again; a skipped
// answer holds back only the checks that need it (the result is still given).
import { test } from "node:test";
import assert from "node:assert/strict";
import { clarifyPlan, understoodOf, clarifyStats, HOME_FIELDS, MAX_ASKED, NOT_A_HOME_KWP } from "./clarify.js";
import { assessOffer } from "./assessOffer.js";
import { verdictsOf } from "./offerVerdicts.js";
import { demoData } from "./offerDemos.js";
import { mockOffer } from "./offerMock.js";
import { normalizeOffer } from "./offerModel.js";
import { goodOffer, fuzzInputs, SUN } from "./assessFixtures.testutil.js";

const TECHNICAL = /voc|isc|vmp|imp|mppt|coefficient|tc|string|phase|cable|breaker|datasheet|kwp|inverter|battery|panel/i;

test("an ordinary home offer asks two or three questions, and never a technical one", () => {
  const offers = [...demoData().map((d) => normalizeOffer(d.offer)), normalizeOffer(mockOffer().offer), goodOffer()];
  for (const offer of offers) {
    for (const known of [{}, offer.siteLocality && offer.siteLocality.value ? { place: "document" } : {}]) {
      const p = clarifyPlan({ offer, known });
      assert.ok(p.ask.length >= 2 && p.ask.length <= MAX_ASKED, `${p.ask.join(",")} for ${JSON.stringify(known)}`);
      for (const id of [...p.ask, ...p.later]) {
        assert.ok(HOME_FIELDS.includes(id), id);
        assert.doesNotMatch(id, TECHNICAL);
      }
    }
  }
});

test("the questions come highest impact first, and a medium one only while there is room", () => {
  const offer = goodOffer();
  const p = clarifyPlan({ offer });
  assert.deepEqual(p.ask, ["place", "use", "operator"]);
  assert.ok(p.later.includes("orientation") && p.later.includes("profile"));
  // the offer names the place: the roof's direction takes its turn
  const q = clarifyPlan({ offer, known: { place: "document" } });
  assert.deepEqual(q.ask, ["use", "operator", "orientation"]);
  // the fuzz: whatever is known, the order never puts a lower impact before a higher one, and never asks more than three
  const rank = { high: 3, medium: 2, low: 1 };
  let n = 0;
  for (const input of fuzzInputs(11, 200)) {
    n++;
    const known = Object.fromEntries(HOME_FIELDS.filter((_, i) => (n + i) % 3 === 0).map((k) => [k, "person"]));
    const r = clarifyPlan({ offer: normalizeOffer(input.offer), known, market: input.site.market });
    assert.ok(r.ask.length <= MAX_ASKED);
    const imp = r.ask.map((id) => rank[r.fields.find((f) => f.id === id).impact]);
    for (let i = 1; i < imp.length; i++) assert.ok(imp[i] <= imp[i - 1], r.ask.join(","));
    for (const id of Object.keys(known)) assert.ok(!r.ask.includes(id) && !r.later.includes(id), `asked again: ${id}`);
  }
});

test("an answer already given or skipped in this tab is never asked twice", () => {
  const offer = goodOffer();
  const p = clarifyPlan({ offer, known: { place: "document" }, answered: ["use", "operator"] });
  // this offer has a battery, so the home's day weighs less (low) and waits in the full form
  assert.deepEqual(p.ask, ["orientation"]);
  assert.deepEqual(p.later, ["profile", "kind"]);
  const noBattery = goodOffer((r) => { r.lines = r.lines.filter((l) => l.category !== "battery"); r.stated.batteryKwhNominal = null; r.stated.batteryKwhUsable = null; r.topology = "on_grid"; });
  assert.deepEqual(clarifyPlan({ offer: noBattery, known: { place: "document" }, answered: ["use", "operator"] }).ask, ["orientation", "profile"]);
  const all = clarifyPlan({ offer, known: { place: "demo", use: "demo", operator: "demo", orientation: "demo", profile: "demo", kind: "demo" } });
  assert.deepEqual(all.ask, []);
  assert.deepEqual(all.waiting, []);
});

test("the supplier is asked only in Moldova, the kind of property only for a large system, the day at home only for a home", () => {
  const offer = goodOffer();
  assert.ok(!clarifyPlan({ offer, market: "RO" }).ask.includes("operator"));
  const big = goodOffer((r) => { r.stated.dcKwp = { value: NOT_A_HOME_KWP + 10, source: { kind: "proposal", page: 1, quote: "" } }; });
  assert.equal(clarifyPlan({ offer: big }).fields.find((f) => f.id === "kind").impact, "medium");
  assert.equal(clarifyPlan({ offer }).fields.find((f) => f.id === "kind").impact, "low");
  assert.equal(clarifyPlan({ offer, kind: "business" }).fields.find((f) => f.id === "profile").impact, "none");
});

test("without an answer: the place, the use and the supplier make their checks wait; the roof and the day are estimated", () => {
  const p = clarifyPlan({ offer: goodOffer() });
  assert.deepEqual(p.waiting.sort(), ["operator", "place", "use"]);
  assert.deepEqual(p.estimated.sort(), ["kind", "orientation", "profile"]);
});

test("a skipped use holds back only fit and money: production, the documents and the equipment are still checked", () => {
  const offer = goodOffer();
  const full = assessOffer({ offer, site: { market: "MD", operator: "premier" }, sun: SUN, use: { kwhYear: 7000 }, today: "2026-12-14" }).assessment;
  const noUse = assessOffer({ offer, site: { market: "MD", operator: "premier" }, sun: SUN, use: { kwhYear: null, billMonth: null }, today: "2026-12-14" }).assessment;
  const label = (a, id) => verdictsOf(a).byArea[id].label;
  const rec = (a, id) => a.records.find((r) => r.id === id);
  // the payback and the fit wait for the use; nothing else changes
  assert.equal(rec(noUse, "fin.payback").status, "incomplete");
  assert.notEqual(rec(full, "fin.payback").status, "incomplete");
  assert.equal(rec(noUse, "energy.sizing").status, "incomplete");
  assert.ok(rec(noUse, "energy.production").status !== "incomplete");
  for (const id of ["production", "document", "equipment", "technical", "completeness"]) assert.equal(label(noUse, id), label(full, id), id);
  // without the supplier, only the money waits
  const noOp = assessOffer({ offer, site: { market: "MD", operator: null }, sun: SUN, use: { kwhYear: 7000 }, today: "2026-12-14" }).assessment;
  assert.equal(rec(noOp, "fin.payback").status, "incomplete");
  for (const id of ["production", "document", "equipment", "technical"]) assert.equal(label(noOp, id), label(full, id), id);
});

test("what VoltMira understood: sizes, parts, price and who and where, only from the documents", () => {
  const u = understoodOf(normalizeOffer(mockOffer().offer));
  assert.ok(u.dcKwp > 0);
  assert.ok(u.panels && u.panels.count > 0 && u.panels.watt > 0);
  assert.ok(u.price > 0);
  assert.equal(u.currency, "MDL");
  const bare = understoodOf(normalizeOffer({}));
  assert.equal(bare.dcKwp, null);
  assert.equal(bare.panels, null);
  assert.equal(bare.price, null);
  assert.equal(understoodOf(null), null);
});

test("the evaluation counts (never measured on the live site): questions, fields filled from documents, corrections", () => {
  const offer = goodOffer();
  offer.stated.priceTotal._orig = 1000;
  const plan = clarifyPlan({ offer, known: { place: "document" } });
  const s = clarifyStats({ offer, plan });
  assert.equal(s.asked, 3);
  assert.equal(s.fromDocuments, 1);
  assert.equal(s.fields, 6);
  assert.equal(s.filledPct, 17);
  assert.equal(s.corrections, 1);
});
