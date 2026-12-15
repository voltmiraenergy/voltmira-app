// lib/offerVerdicts.js: the seven areas, the five labels from the written rule table, critical findings first, the headline never better
// than the worst label, the completeness table's three ways of missing, the equipment papers, and the normalised comparison.
import { test } from "node:test";
import assert from "node:assert/strict";
import { severityOf } from "@voltmira/engine/evidence";
import { assessOffer } from "./assessOffer.js";
import { assessTechnical } from "./assessTechnical.js";
import { normalizeOffer } from "./offerModel.js";
import { fuzzInputs, rawGoodOffer, goodOffer, ctxOf, SUN, F } from "./assessFixtures.testutil.js";
import { AREAS, LABELS, LABEL_RULES, LABEL_WORSE, areaOf, labelFor, verdictsOf, bySeverity, completenessOf, missingItems } from "./offerVerdicts.js";
import { headlineOf, splitQuestions } from "./offerHeadline.js";
import { compareOffers } from "./offerCompare.js";

const rec = (id, status, outcome, over = {}) => ({ id, dimension: over.dimension || "evidence", code: over.code || "x", status, outcome, inputs: over.inputs || [], ...over });
const assess = (raw, over = {}) => {
  const res = assessOffer({ offer: raw, site: { market: "MD", operator: "premier" }, sun: SUN, use: { kwhYear: 7000 }, today: "2026-12-13", ...over });
  assert.equal(res.ok, true, JSON.stringify(res.problems || res.code));
  return res.assessment;
};

test("the rule table: first row that matches gives the label, and every label has a row", () => {
  assert.deepEqual([...new Set(LABEL_RULES.map((r) => r.label))].sort(), [...LABELS].sort());
  // 1: nothing concluded
  assert.deepEqual(labelFor("production", []).label, "insufficient");
  assert.equal(labelFor("production", [rec("energy.production", "incomplete", "attention")]).rule, "nothing_concluded");
  // 2: a red finding, whatever else is there
  const red = labelFor("technical", [rec("tech.ac", "stated", "ok"), rec("tech.string.voc_cold", "estimated", "problem", { dimension: "technical" }), rec("tech.protection", "stated", "attention")]);
  assert.deepEqual([red.label, red.rule, red.decidedBy], ["inconsistent", "any_problem", "tech.string.voc_cold"]);
  // 3: a request for clarification, or two documents disagreeing (document quality only)
  assert.equal(labelFor("completeness", [rec("evidence.scope", "stated", "attention"), rec("evidence.terms", "stated", "ok")]).label, "clarify");
  assert.deepEqual(labelFor("document", [rec("doc.arith.lines", "validated", "ok", { dimension: "document", inputs: [{ grade: "proposal" }] }), rec("doc.arith.total", "validated", "ok", { dimension: "document", inputs: [{ grade: "proposal" }] })], { conflicts: 1 }).rule, "conflicting_values");
  // 4: the main check missing, even though another finding is fine
  const eq = labelFor("equipment", [rec("evidence.equipment", "stated", "ok", { inputs: [{ grade: "proposal" }] }), rec("evidence.documentation", "incomplete", "attention")]);
  assert.deepEqual([eq.label, eq.rule, eq.decidedBy], ["insufficient", "main_unchecked", "evidence.documentation"]);
  // 5: nothing wrong, but something open or on low confidence
  assert.equal(labelFor("completeness", [rec("evidence.scope", "stated", "ok", { inputs: [{ grade: "proposal" }] }), rec("evidence.installer", "incomplete", "attention")]).rule, "some_unchecked");
  assert.equal(labelFor("financial", [rec("fin.payback", "estimated", "ok", { dimension: "financial", inputs: [{ grade: "public_data", verification: "unverified" }] })]).rule, "low_confidence");
  // 6: every finding checked and fine
  assert.deepEqual(labelFor("completeness", [rec("evidence.scope", "stated", "ok", { inputs: [{ grade: "proposal" }] })]), { label: "verified", rule: "all_fine", decidedBy: null });
});

test("never better than the worst: in 400 generated offers, each label agrees with its findings and the headline with the labels", () => {
  let n = 0;
  for (const input of fuzzInputs(11, 400)) {
    const res = assessOffer({ ...input, today: "2026-12-13" });
    if (!res.ok) continue;
    n++;
    const a = res.assessment;
    const v = verdictsOf(a);
    // every finding in exactly one area, the most severe first
    assert.equal(v.areas.reduce((s, x) => s + x.records.length, 0), a.records.length);
    for (const x of v.areas) {
      const sev = x.records.map((r) => ["critical", "major", "minor", "info"].indexOf(severityOf(r)));
      assert.deepEqual(sev, [...sev].sort((p, q) => p - q), `${x.id}: most severe first`);
      const done = x.records.filter((r) => r.status !== "incomplete");
      if (done.some((r) => r.outcome === "problem")) assert.equal(x.label, "inconsistent", x.id);
      else if (done.some((r) => r.outcome === "attention")) assert.equal(x.label, "clarify", x.id);
      if (x.label === "verified") assert.ok(x.records.every((r) => r.status !== "incomplete" && r.outcome === "ok"), x.id);
      if (x.label === "inconsistent") assert.ok(done.some((r) => r.outcome === "problem"), `${x.id}: never "significant inconsistencies" without a red finding`);
    }
    const h = headlineOf(a);
    assert.equal(h.worst, v.worst);
    if (v.worst === "inconsistent") assert.equal(h.code, "hl_problem");
    if (["clarify", "inconsistent"].includes(v.worst)) assert.notEqual(h.code, "hl_all_clear", "nothing to clear up while an area asks for clarification");
    if (["hl_clarify", "hl_clarify_read"].includes(h.code)) assert.ok(["verified", "consistent"].includes(v.byArea.document.label), "the numbers hold together only when the document area is fine");
    // the findings to read first are the critical and major ones, critical before major
    assert.ok(v.first.every((r) => ["critical", "major"].includes(severityOf(r))));
    const firstSev = v.first.map((r) => severityOf(r));
    assert.ok(firstSev.lastIndexOf("critical") < (firstSev.indexOf("major") === -1 ? Infinity : firstSev.indexOf("major")) || !firstSev.includes("critical"));
  }
  assert.ok(n > 300, "the fuzz produced assessments");
  assert.deepEqual(Object.keys(LABEL_WORSE).sort(), [...LABELS].sort());
});

test("critical first: a critical finding's question is the first one to send", () => {
  const a = {
    records: [
      rec("fin.payback", "estimated", "problem", { dimension: "financial" }),
      rec("tech.string.voc_cold", "estimated", "problem", { dimension: "technical" }),
      rec("doc.arith.total", "incompatible", "attention", { dimension: "document", code: "arith_total_off" }),
    ],
    questions: [{ code: "q_fin_basis", from: ["fin.payback"] }, { code: "q_total", from: ["doc.arith.total"] }, { code: "q_design_temps", from: ["tech.string.voc_cold"] }],
  };
  assert.deepEqual(bySeverity(a.records).map((r) => r.id), ["tech.string.voc_cold", "fin.payback", "doc.arith.total"]);
  assert.deepEqual(splitQuestions(a).primary.map((q) => q.code), ["q_design_temps", "q_fin_basis", "q_total"]);
  assert.deepEqual(verdictsOf(a).first.map((r) => r.id), ["tech.string.voc_cold", "fin.payback", "doc.arith.total"]);
});

test("the headline no longer says the numbers hold together when the offer's own total is off", () => {
  const raw = rawGoodOffer();
  raw.stated.priceTotal = F(80000);
  const a = assess(raw);
  const total = a.records.find((r) => r.id === "doc.arith.total");
  assert.equal(total.code, "arith_total_off");
  const v = verdictsOf(a);
  assert.ok(["clarify", "inconsistent"].includes(v.byArea.document.label));
  assert.ok(["hl_clarify_doc_off", "hl_problem"].includes(headlineOf(a).code), headlineOf(a).code);
});

test("every check lands in an area that is one of the seven, and an unknown check falls back by its dimension", () => {
  const a = assess(rawGoodOffer());
  for (const r of a.records) assert.ok(AREAS.includes(areaOf(r)), r.id);
  assert.equal(areaOf({ id: "energy.dcac", dimension: "energy" }), "technical");
  assert.equal(areaOf({ id: "outage.behaviour", dimension: "outage" }), "fit");
  assert.equal(areaOf({ id: "fin.something_new", dimension: "financial" }), "financial");
  assert.equal(areaOf({ id: "evidence.documentation", dimension: "evidence" }), "equipment");
});

test("completeness: in this offer, in another document, not in this quote, not shown in any document, confirmed missing, documents disagree", () => {
  const src = (doc) => ({ kind: "proposal", page: 2, label: "", quote: "x", check: "verified", doc });
  // one document: a gap is "not in this quote" (a contract nobody has seen may still have it)
  const one = rawGoodOffer();
  one.scope.monitoring = { status: "not_stated", source: {} };
  one.scope.permits = { status: "excluded", source: src() };
  one.terms.validityDays = F(null);
  let rows = completenessOf(assess(one)).rows;
  const row = (rs, item) => rs.find((r) => r.item === item);
  assert.equal(row(rows, "monitoring").state, "not_in_quote");
  assert.equal(row(rows, "monitoring").ask, "q_monitoring");
  assert.equal(row(rows, "permits").state, "confirmed_missing", "only a document saying so makes it confirmed");
  assert.equal(row(rows, "mounting").state, "in_offer");
  assert.equal(row(rows, "validity").state, "not_in_quote");
  assert.equal(row(rows, "panel product warranty").years, 12);
  assert.equal(row(rows, "payment").steps, 3);
  // several documents: a gap is "not shown in any document"; an item only another document states is "in another document"
  const many = rawGoodOffer();
  many.documents = [{ id: "D1", role: "offer", name: "oferta.pdf", kind: "pdf" }, { id: "D2", role: "other", name: "anexa.pdf", kind: "pdf" }];
  many.scope.monitoring = { status: "not_stated", source: {} };
  many.scope.earthing = { status: "included", source: src("D2") };
  many.scope.mounting = { status: "included", source: src("D1") };
  rows = completenessOf(assess(many)).rows;
  assert.equal(row(rows, "monitoring").state, "not_shown");
  assert.equal(row(rows, "earthing").state, "other_doc");
  assert.equal(row(rows, "mounting").state, "in_offer");
  assert.equal(completenessOf(assess(many)).documents, 2);
  // two documents disagree on an item: neither is picked
  const split = rawGoodOffer();
  split.scope.meter = { status: "not_stated", source: {}, conflict: [{ status: "included", source: src("D1") }, { status: "excluded", source: src("D2") }] };
  const a = assess(split);
  assert.equal(row(completenessOf(a).rows, "meter").state, "conflicting");
  assert.ok(missingItems(a).some((r) => r.item === "meter"));
  // no battery, no battery warranty row
  const noBat = rawGoodOffer();
  noBat.lines = noBat.lines.filter((l) => l.category !== "battery");
  noBat.stated.batteryKwhNominal = F(null); noBat.topology = "on_grid";
  assert.equal(row(completenessOf(assess(noBat)).rows, "battery warranty"), undefined);
});

// the equipment is real (VoltMira's register, engine/equipment); the offer around it is the fixture's invented one
const kit = ({ panel = ["Jinko Solar", "JKM435N-54HL4R", 435], inverter = ["Deye", "SUN-6K-SG04LP3-EU", 6], battery = true } = {}) => (r) => {
  r.lines[0] = { ...r.lines[0], maker: panel[0], model: panel[1], description: `${panel[0]} ${panel[1]}`, quantity: F(12), unitRating: F(panel[2]), ratingUnit: "Wp" };
  r.lines[1] = { ...r.lines[1], maker: inverter[0], model: inverter[1], description: `${inverter[0]} ${inverter[1]}`, unitRating: F(inverter[2]), ratingUnit: "kW" };
  r.stated.dcKwp = F((12 * panel[2]) / 1000);
  r.stated.acKw = F(inverter[2]);
  if (!battery) { r.lines = r.lines.filter((l) => l.category !== "battery"); r.stated.batteryKwhNominal = F(null); r.topology = "on_grid"; }
};
const docs = (opts) => assessTechnical(ctxOf(goodOffer(kit(opts)))).find((r) => r.id === "evidence.documentation");

test("the equipment's papers: every part in the register, some, or none; a datasheet for each part, never a judgement of the part", () => {
  const all = docs({ battery: false });
  assert.deepEqual([all.code, all.status, all.outcome], ["docs_all", "stated", "ok"]);
  assert.deepEqual(all.result.parts.map((x) => [x.category, x.source]), [["panel", "ds_register"], ["inverter", "ds_register"]]);
  const some = docs({ battery: true });
  assert.deepEqual([some.code, some.outcome, some.result.without], ["docs_some", "attention", ["battery"]]);
  assert.ok(some.questions.some((q) => q.code === "q_datasheets"));
  assert.deepEqual(some.missing.map((m) => m.item), ["datasheet_battery"]);
  const none = docs({ panel: ["Exemplu Solar", "ES-550M", 550], inverter: ["Exemplu Power", "EP-6H", 6] });
  assert.deepEqual([none.code, none.status, none.result.without], ["docs_none", "incomplete", ["panel", "inverter", "battery"]]);
});

test("comparison: per kWp and per kWh produced, the seven labels and what each offer does not show, in the order added, never sorted by price", () => {
  const cheap = rawGoodOffer();
  cheap.scope.earthing = { status: "not_stated", source: {} };
  const dear = rawGoodOffer();
  dear.stated.priceTotal = F(90000);
  const entry = (raw, label) => ({ assessment: assess(raw), offer: normalizeOffer(raw), label });
  const { columns } = compareOffers([entry(dear, "B"), entry(cheap, "A")]);
  assert.deepEqual(columns.map((c) => c.label), ["B", "A"], "the order the offers were added");
  for (const c of columns) {
    assert.ok(Array.isArray(c.expectedKwh));
    assert.ok(c.perKwhYear > 0);
    assert.deepEqual(Object.keys(c.areas), AREAS);
    assert.ok(Object.values(c.areas).every((l) => LABELS.includes(l)));
  }
  const a = columns[1];
  const prodA = entry(cheap).assessment.records.find((r) => r.id === "energy.production").result.expectedKwh;
  assert.equal(a.perKwhYear, Math.round((a.price / prodA) * 100) / 100);
  assert.ok(a.missing.some((m) => m.item === "earthing"));
  assert.ok(!columns[0].missing.some((m) => m.item === "earthing"));
  // no production figure: the price per kWh stays unknown, never 0
  const noSun = { ...entry(cheap), assessment: assessOffer({ offer: cheap, site: { market: "MD", operator: "premier" }, sun: null, use: { kwhYear: 7000 }, today: "2026-12-13" }).assessment };
  assert.equal(compareOffers([noSun]).columns[0].perKwhYear, null);
});

// ---------------------------------------------------------------- missing information never earns a good label (brief 2.3)

/** The check each area cannot be judged without (the MAIN table of lib/offerVerdicts.js, pinned here on purpose). */
const MAIN_OF = {
  document: (r) => r.id === "doc.arith.lines" || r.id === "doc.arith.total",
  production: (r) => r.id === "energy.production",
  fit: (r) => r.id === "energy.sizing",
  financial: (r) => r.id === "fin.payback",
  completeness: (r) => r.id === "evidence.scope",
  equipment: (r) => r.id === "evidence.documentation",
  technical: (r) => r.id.startsWith("tech.string"),
};
const GOOD = ["verified", "consistent"];

test("an area whose main check is missing or could not be made is never Verified or Generally consistent, and an open or low-confidence finding is never Verified", () => {
  const MAIN_ID = { document: "doc.arith.total", production: "energy.production", fit: "energy.sizing", financial: "fin.payback", completeness: "evidence.scope", equipment: "evidence.documentation", technical: "tech.string.voc_cold" };
  const SIDE_ID = { document: "doc.arith.dc", production: "energy.clipping", fit: "outage.behaviour", financial: "fin.claim", completeness: "evidence.terms", equipment: "evidence.equipment", technical: "tech.ac" };
  const DIM = { document: "document", production: "energy", fit: "energy", financial: "financial", completeness: "evidence", equipment: "evidence", technical: "technical" };
  // the ways a finding can be without anything wrong in it: absent, open (could not be concluded), fine on firm inputs, fine on weak ones
  const STATES = {
    absent: null,
    open: (id, dim) => rec(id, "incomplete", "attention", { dimension: dim }),
    open_ok: (id, dim) => rec(id, "incomplete", "ok", { dimension: dim }),
    fine_high: (id, dim) => rec(id, "stated", "ok", { dimension: dim, inputs: [{ grade: "proposal" }] }),
    fine_assumed: (id, dim) => rec(id, "estimated", "ok", { dimension: dim, inputs: [{ grade: "assumption" }] }),
    fine_unverified: (id, dim) => rec(id, "estimated", "ok", { dimension: dim, inputs: [{ grade: "public_data", verification: "unverified" }] }),
  };
  const names = Object.keys(STATES);
  let n = 0;
  for (const area of AREAS) {
    for (const m of names) for (const s1 of names) for (const s2 of names) {
      const recs = [[MAIN_ID[area], m], [SIDE_ID[area], s1], [SIDE_ID[area] + ".2", s2]]
        .map(([id, st]) => (STATES[st] ? STATES[st](id, DIM[area]) : null)).filter(Boolean);
      const { label } = labelFor(area, recs);
      const why = `${area}: main ${m}, others ${s1} and ${s2} gave ${label}`;
      n++;
      if (!recs.some((r) => r.status !== "incomplete")) assert.equal(label, "insufficient", why);
      if (m === "absent" || m === "open" || m === "open_ok") assert.ok(!GOOD.includes(label), why);
      if (recs.some((r) => r.status === "incomplete")) assert.notEqual(label, "verified", why);
      if ([m, s1, s2].some((x) => x === "fine_assumed" || x === "fine_unverified")) assert.notEqual(label, "verified", why);
    }
  }
  assert.equal(n, AREAS.length * names.length ** 3);
});

test("in 400 generated offers, no area without its main check is Verified or Generally consistent, and the headline is never better", () => {
  let n = 0, missingMain = 0;
  for (const input of fuzzInputs(23, 400)) {
    const res = assessOffer({ ...input, today: "2026-12-13" });
    if (!res.ok) continue;
    n++;
    const v = verdictsOf(res.assessment);
    for (const x of v.areas) {
      const main = x.records.filter(MAIN_OF[x.id]);
      if (!main.some((r) => r.status !== "incomplete")) {
        missingMain++;
        assert.ok(!GOOD.includes(x.label), `${x.id} is ${x.label} without its main check`);
        assert.ok(!GOOD.includes(v.worst), `the sheet is ${v.worst} while ${x.id} lacks its main check`);
      }
      if (x.records.some((r) => r.status === "incomplete")) assert.notEqual(x.label, "verified", `${x.id}: verified with an open finding`);
    }
  }
  assert.ok(n > 300, `enough offers assessed (${n})`);
  assert.ok(missingMain > 0, "the generator does produce areas whose main check could not be made");
});
