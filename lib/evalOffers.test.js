import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { compareSample, summarize, mixOf, evaluateGate, renderReport, checkTruth, matchLines, truthView, offerView, groupOf, GATE, CLAIM_GATE, FIELDS, SECONDARY, TAXONOMY, CHECK_STATES } from "./evalOffers.js";
import { mockOffer } from "./offerMock.js";
import { normalizeOffer } from "./offerModel.js";
import { mergeReadings } from "./docMerge.js";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const template = JSON.parse(fs.readFileSync(root + "eval/truth.template.json", "utf8"));
// the invented mock proposal reads exactly as the template says (with the template's invented makers and models put on its lines), except
// that its battery line total was misread on purpose: shown as "to check" and flagged, so it is a wrong value but not a silent one
const KIT = [["Exemplu Solar", "EX-550M-72"], ["Exemplu Power", "EX-6K-H"], ["Exemplu Power", "EX-B10"]];
const fresh = () => {
  const m = mockOffer();
  const offer = structuredClone(m.offer);
  KIT.forEach(([maker, model], i) => { offer.lines[i].maker = maker; offer.lines[i].model = model; });
  return { offer, flags: structuredClone(m.flags) };
};
const run = (mutate) => { const r = fresh(); mutate && mutate(r); return compareSample(template, r.offer, r.flags); };
const bad = (rows) => rows.filter((r) => r.status !== "correct");
const rowOf = (rows, field) => rows.filter((r) => r.field === field);

test("the template is a valid truth file, and a perfect reading of it is all correct", () => {
  assert.deepEqual(checkTruth(template), []);
  const rows = run();
  assert.deepEqual(bad(rows).map((r) => r.field + ":" + r.status), ["lines.lineTotal:wrong"], "only the misread battery line total");
  assert.equal(bad(rows)[0].warned, true, "which the screen marks");
  assert.ok(rows.length >= 30, "many cases (" + rows.length + ")");
  const s = summarize([{ id: 1, format: "pdf", rows }]);
  assert.equal(s.correct, s.cases - 1);
  assert.deepEqual(s.silent, []);
  assert.deepEqual(new Set(rows.map((r) => r.field)).has("stated.acKw"), false, "a value the document does not state and the reader did not return is not a case");
});

test("every critical field is compared, and units are normalised before they are", () => {
  const ids = new Set(run().map((r) => r.field));
  for (const [id] of FIELDS) if (!["stated.acKw", "stated.batteryKwhUsable", "documents.association"].includes(id)) assert.ok(ids.has(id), id + " is compared");
  // a panel read as 0.55 kWp is the same 550 Wp
  const rows = run(({ offer }) => { const l = offer.lines[0]; l.unitRating.value = 0.55; l.ratingUnit = "kWp"; });
  assert.deepEqual(bad(rows).map((r) => r.field), ["lines.lineTotal"]);
});

test("a wrong value with its quote found and no flag is a silent error; one the screen marks is not", () => {
  const silent = run(({ offer }) => { offer.lines[1].quantity.value = 2; offer.lines[1].quantity.source.check = "verified"; });
  assert.deepEqual(bad(silent).map((r) => r.field).sort(), ["inverters.acKw", "inverters.count", "lines.lineTotal", "lines.quantity"], "the wrong quantity shows in every field it feeds");
  const s1 = summarize([{ id: 1, format: "pdf", rows: silent }]);
  assert.ok(s1.silent.some((x) => x.field === "lines.quantity"), "silent");
  assert.ok(s1.silent.every((x) => x.sample === 1));

  const marked = run(({ offer }) => { offer.lines[1].quantity.value = 2; offer.lines[1].quantity.source.check = "quote_only"; });
  const s2 = summarize([{ id: 1, format: "pdf", rows: marked }]);
  assert.deepEqual(s2.silent, [], "the screen marks the value ('words found, but not this number'), so it is not silent");
  assert.equal(s2.flaggedWrongRate, 1);

  const flagged = run(({ offer, flags }) => { offer.lines[1].quantity.value = 2; offer.lines[1].quantity.source.check = "verified"; flags.push({ code: "rating_implausible", line: "L2" }); });
  assert.deepEqual(summarize([{ id: 1, format: "pdf", rows: flagged }]).silent, [], "a flag on the line is a warning");
});

test("a value where the document states none is unsupported; a value not returned is missing and never silent", () => {
  const rows = run(({ offer }) => { offer.stated.acKw = { ...offer.stated.dcKwp, value: 6 }; offer.currency.value = null; });
  const ac = rowOf(rows, "stated.acKw")[0];
  assert.equal(ac.status, "unsupported");
  assert.equal(ac.taxonomy, "unsupported_value");
  const cur = rowOf(rows, "currency")[0];
  assert.equal(cur.status, "missing");
  const s = summarize([{ id: 1, format: "pdf", rows }]);
  assert.ok(s.silent.some((x) => x.field === "stated.acKw"), "an unsupported value that looks verified is silent");
  assert.ok(!s.silent.some((x) => x.field === "currency"), "a missing value is not silent: the screen shows an empty box");
  assert.equal(s.fields.find((f) => f.id === "currency").missing, 1);
});

test("wrong values are classed: units and number format, a value from another row, a quantity, a currency", () => {
  const rows = run(({ offer }) => {
    offer.stated.priceTotal.value = 72967200;               // thousands separator read as a million
    offer.claims.annualKwh.value = 6.6;                     // the DC capacity, read from the wrong row
    offer.lines[0].quantity.value = 13;
    offer.currency.value = "EUR";
  });
  const t = (f) => rowOf(rows, f)[0].taxonomy;
  assert.equal(t("stated.priceTotal"), "units_or_number_format");
  assert.equal(t("claims.annualKwh"), "table_split");
  assert.equal(t("panels.count"), "quantity");
  assert.equal(t("currency"), "currency_or_vat");
  for (const r of bad(rows)) assert.ok(TAXONOMY.includes(r.taxonomy), r.taxonomy);
});

test("lines are matched whatever their order; a dropped line is missing, an invented one is unsupported", () => {
  const reordered = run(({ offer }) => { offer.lines.reverse(); });
  assert.deepEqual(bad(reordered).map((r) => r.field), ["lines.lineTotal"]);
  const dropped = run(({ offer }) => { offer.lines.pop(); });
  const f = rowOf(dropped, "lines.found");
  assert.equal(f.filter((r) => r.status === "missing").length, 1);
  const extra = run(({ offer }) => { offer.lines.push({ ...structuredClone(offer.lines[3]), id: "L9", category: "other", description: "Extra", quantity: { ...offer.lines[3].quantity, value: 3 }, unitPrice: { ...offer.lines[3].unitPrice, value: 111 }, lineTotal: { ...offer.lines[3].lineTotal, value: 333 } }); });
  assert.equal(rowOf(extra, "lines.found").filter((r) => r.status === "unsupported").length, 1);
  // the matcher itself: a different category never matches
  const tv = truthView(template), ov = offerView(fresh().offer, []);
  const m = matchLines(tv.lines, ov.lines);
  assert.equal(m.pairs.length, 5);
  assert.deepEqual([m.missing, m.extra], [[], []]);
});

test("the payment schedule is compared as a whole, in any order", () => {
  assert.deepEqual(bad(run(({ offer }) => { offer.terms.payment.reverse(); })).map((r) => r.field), ["lines.lineTotal"]);
  const rows = run(({ offer }) => { offer.terms.payment[0].pct = 60; });
  assert.equal(rowOf(rows, "payment.pcts")[0].status, "wrong");
});

const right = ({ offer, flags }) => { offer.lines[2].lineTotal.value = 21500; offer.lines[2].lineTotal.source.check = "verified"; flags.length = 0; };
const runRight = (mutate) => run((r) => { right(r); mutate && mutate(r); });

test("the gate needs enough proposals, enough cases, high accuracy and no silent error", () => {
  const perfect = (n, format) => ({ id: n, format, rows: runRight() });
  const eight = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => perfect(n, n <= 4 ? "pdf" : n <= 6 ? "xlsx" : "scan"));
  assert.equal(summarize(eight).overall, 1);
  const mix = mixOf(eight.map((s) => ({ format: s.format, language: "ro", hasBattery: true, topology: "hybrid" })));
  const g = evaluateGate(summarize(eight), mix);
  assert.equal(g.passed, true, g.reasons.join("; "));

  // the pilot gate needs photos or scans among the eight, since production reads them too
  const textOnly = eight.map((s, i) => ({ ...s, format: i < 6 ? s.format : "csv" }));
  const gt = evaluateGate(summarize(textOnly), mixOf(textOnly.map((s) => ({ format: s.format }))));
  assert.equal(gt.passed, false);
  assert.ok(gt.reasons.some((r) => /photos or scans/.test(r)));

  // a required field nobody stated in the sample cannot be called accurate; a secondary one does not decide the gate
  const sansPayback = eight.map((s) => ({ ...s, rows: s.rows.filter((r) => r.field !== "claims.paybackYears") }));
  const gp = evaluateGate(summarize(sansPayback), mix);
  assert.equal(gp.passed, false);
  assert.ok(gp.reasons.some((r) => /claims\.paybackYears: 0 cases/.test(r)));
  assert.ok(summarize(eight).fields.filter((f) => SECONDARY.has(f.id) && f.cases === 0).length >= 2, "the template states no AC capacity and no usable battery capacity");

  // too few proposals or the wrong mix
  const few = eight.slice(0, 3);
  const gf = evaluateGate(summarize(few), mixOf(few.map((s) => ({ format: s.format }))));
  assert.equal(gf.passed, false);
  assert.ok(gf.reasons.some((r) => /proposals/.test(r)) && gf.reasons.some((r) => /workbooks/.test(r)));

  // one silent error fails it however good the rest is
  const withSilent = eight.map((s, i) => (i ? s : { ...s, rows: runRight(({ offer }) => { offer.lines[1].quantity.value = 2; }) }));
  const gs = evaluateGate(summarize(withSilent), mix);
  assert.equal(gs.passed, false);
  assert.ok(gs.reasons.some((r) => /silent/.test(r)));

  // a field below 90 % fails
  const weak = eight.map((s, i) => (i < 2 ? { ...s, rows: runRight(({ offer }) => { offer.stated.priceTotal.source.check = "quote_only"; offer.stated.priceTotal.value = 1; }) } : s));
  const gw = evaluateGate(summarize(weak), mix);
  assert.equal(gw.passed, false);
  assert.ok(gw.reasons.some((r) => /stated\.priceTotal/.test(r)));
  assert.deepEqual(GATE, { minSamples: 8, minPdf: 4, minXlsx: 2, minImage: 2, minSets: 0, overall: 0.95, perField: 0.9, minCasesPerField: 3, silentErrors: 0 }, "the pilot thresholds");
  assert.deepEqual(CLAIM_GATE, { minSamples: 50, minPdf: 20, minXlsx: 5, minImage: 10, minSets: 5, overall: 0.95, perField: 0.9, minCasesPerField: 10, silentErrors: 0 }, "the accuracy-claim thresholds");

  // eight perfect proposals pass the pilot gate and never the accuracy-claim gate
  const gc = evaluateGate(summarize(eight), mix, CLAIM_GATE);
  assert.equal(gc.passed, false);
  for (const re of [/8 proposals \(at least 50/, /photos or scans \(at least 10/, /0 document sets \(at least 5/, /cases \(at least 10 needed\)/]) assert.ok(gc.reasons.some((r) => re.test(r)), re);
});

test("the report says PASSED only when the gate is, and holds no text or value from any document", () => {
  const SECRET = "ZZ-SENTINEL-NAME";
  const rows = run(({ offer }) => { offer.lines[0].description = SECRET; offer.lines[0].maker = SECRET; offer.fileName = SECRET + ".pdf"; offer.stated.priceTotal.value = 4242424; });
  const samples = [{ id: 1, format: "pdf", rows }];
  const summary = summarize(samples), mix = mixOf([{ format: "pdf", language: "ro", hasBattery: true, topology: "hybrid" }]);
  const gate = evaluateGate(summary, mix), claim = evaluateGate(summary, mix, CLAIM_GATE);
  const md = renderReport({ date: "2026-11-04", model: "m", mix, summary, gate, claim, runs: [{ ok: true, ms: 1200, tokensIn: 10, tokensOut: 5 }] });
  assert.match(md, /^Gate: NOT PASSED$/m);
  assert.match(md, /^Accuracy claim gate: NOT PASSED$/m);
  assert.ok(!/^Gate: PASSED/m.test(md) && !/^Accuracy claim gate: PASSED/m.test(md));
  for (const leak of [SECRET, "4242424", "72967.2", "1150.5", "Panou", "SolarTech", "Exemplu", "EX-550M"]) assert.ok(!md.includes(leak), "no " + leak);
  assert.match(md, /## How sure the screen was, against what was true/);
  assert.match(md, /## By kind of document/);
  assert.match(md, /Cost per proposal: not computed/);
  const passed = renderReport({ date: "d", model: "m", mix, summary, gate: { passed: true, reasons: [] }, runs: [], prices: { in: 5, out: 25 } });
  assert.match(passed, /^Gate: PASSED$/m);
  assert.match(passed, /^Accuracy claim gate: NOT PASSED$/m, "an accuracy claim needs its own gate, never the pilot's");
  assert.match(passed, /allows no statement of accuracy/);
});

test("a truth file is checked against the format", () => {
  assert.ok(checkTruth({}).length > 5);
  const t = structuredClone(template);
  t.stated.priceTotal = "72967";
  t.lines[0].category = "solar";
  delete t.claims.annualKwh;
  const p = checkTruth(t).join(" | ");
  assert.match(p, /stated\.priceTotal must be a number or null/);
  assert.match(p, /lines\[0\]\.category/);
  assert.match(p, /claims\.annualKwh is missing/);
  assert.deepEqual(checkTruth({ ...template, terms: { ...template.terms, payment: undefined } }).filter((x) => /payment/.test(x)).length, 1);
});
test("makers and models: a model is right when the equipment register would find the same one; a wrong one is classed and silent unless flagged", () => {
  const ok = runRight(({ offer }) => { offer.lines[0].model = "ex 550m/72"; offer.lines[0].maker = "EXEMPLU  solar"; offer.seller.value = "SolarTech Exemplu S.R.L."; });
  assert.deepEqual(bad(ok), [], "spacing, case and punctuation do not matter");
  const wrong = runRight(({ offer }) => { offer.lines[0].model = "EX-550M-74"; });
  const m = rowOf(wrong, "lines.model").find((r) => r.status !== "correct");
  assert.equal(m.status, "wrong");
  assert.equal(m.taxonomy, "model_or_name");
  assert.ok(summarize([{ id: 1, format: "pdf", rows: wrong }]).silent.some((x) => x.field === "lines.model"), "nothing marks a wrong model: silent");
  const flagged = runRight(({ offer, flags }) => { offer.lines[0].model = "EX-550M-74"; flags.push({ code: "rating_implausible", line: "L1" }); });
  assert.deepEqual(summarize([{ id: 1, format: "pdf", rows: flagged }]).silent, [], "a flag on the line marks it");
  // a model not read is missing; a model where the document names none is unsupported
  assert.equal(rowOf(runRight(({ offer }) => { offer.lines[1].model = ""; }), "lines.model").find((r) => r.status !== "correct").status, "missing");
  assert.equal(rowOf(runRight(({ offer }) => { offer.lines[3].model = "RAIL-1"; }), "lines.model").find((r) => r.status !== "correct").status, "unsupported");
  // a model written only in letters the register does not use is never "right"
  const t = structuredClone(template); t.lines[0].model = "Панель";
  const rr = fresh(); rr.offer.lines[0].model = "Панель";
  assert.equal(rowOf(compareSample(t, rr.offer, []), "lines.model").find((r) => r.truth === "Панель").status, "wrong");
});

test("the line matcher uses the model when the numbers alone cannot tell two lines apart", () => {
  const t = structuredClone(template);
  t.lines.splice(1, 0, { category: "panel", maker: "Exemplu Solar", model: "EX-450M-60", quantity: 12, unitRating: 450, ratingUnit: "Wp", unitPrice: 900, lineTotal: 10800 });
  const r = fresh();
  const extra = structuredClone(r.offer.lines[0]);
  Object.assign(extra, { id: "L9", model: "EX-450M-60" });
  extra.unitRating.value = 999; extra.unitPrice.value = 1; extra.lineTotal.value = 2;
  r.offer.lines.unshift(extra);
  r.offer.lines[1].unitRating.value = 999; r.offer.lines[1].unitPrice.value = 1; r.offer.lines[1].lineTotal.value = 3;
  const m = matchLines(truthView(t).lines, offerView(r.offer, []).lines);
  const pairOf = (i) => m.pairs.find((p) => p[0] === i)[1];
  assert.equal(offerView(r.offer, []).lines[pairOf(0)].model, "EX-550M-72", "same quantity, everything else misread: the model decides");
  assert.equal(offerView(r.offer, []).lines[pairOf(1)].model, "EX-450M-60");
});

test("document sets: each value is checked for the document it was read from", () => {
  const t = { ...structuredClone(template), format: "set", documents: [{ files: ["offer.pdf"] }, { files: ["annex-1.jpg", "annex-2.jpg"] }], docOf: { "stated.priceTotal": 1, "claims.annualKwh": 2, lines: 1 } };
  assert.deepEqual(checkTruth(t), []);
  const place = (offer, annual = "D2") => {
    for (const l of offer.lines) for (const k of ["quantity", "unitRating", "unitPrice", "lineTotal"]) l[k].source.doc = "D1";
    offer.stated.priceTotal.source.doc = "D1";
    offer.claims.annualKwh.source.doc = annual;
  };
  const assoc = (rows) => rowOf(rows, "documents.association");
  const r1 = fresh(); place(r1.offer);
  const good = assoc(compareSample(t, r1.offer, r1.flags));
  assert.equal(good.length, 7, "two values and five lines");
  assert.ok(good.every((r) => r.status === "correct"));

  const r2 = fresh(); place(r2.offer, "D1");
  const wrong = compareSample(t, r2.offer, r2.flags);
  const w = assoc(wrong).find((r) => r.status === "wrong");
  assert.deepEqual([w.truth, w.got, w.taxonomy], ["D2", "D1", "wrong_document"]);
  assert.ok(summarize([{ id: 1, format: "set", rows: wrong }]).silent.some((x) => x.field === "documents.association"), "the right number in the wrong document, unmarked: silent");

  // two documents that disagree are shown for the person to choose: marked, not silent
  const r3 = fresh(); place(r3.offer, "D1");
  r3.offer.claims.annualKwh.conflict = [{ value: 8300, source: { kind: "proposal", doc: "D1" } }, { value: 8100, source: { kind: "scan", doc: "D2" } }];
  assert.deepEqual(summarize([{ id: 1, format: "set", rows: compareSample(t, r3.offer, r3.flags) }]).silent, []);

  // a value with no document at all in a set is wrong too; a value not read is not counted here (its own field counts it as missing)
  const r4 = fresh(); place(r4.offer); delete r4.offer.stated.priceTotal.source.doc; r4.offer.claims.annualKwh.value = null;
  const a4 = assoc(compareSample(t, r4.offer, r4.flags));
  assert.equal(a4.length, 6);
  assert.equal(a4.find((r) => r.truth === "D1" && r.got === null).status, "wrong");

  // one document: no association cases at all
  assert.deepEqual(assoc(run()), []);
});

test("calibration: values shown without a mark are counted apart from marked ones, by check state, and missing values by how they were shown", () => {
  const rows = run(({ offer, flags }) => {
    offer.stated.priceTotal.value = 1; offer.stated.priceTotal.source.check = "verified";   // wrong, shown as fine
    offer.claims.annualKwh.value = 2; offer.claims.annualKwh.source.check = "unverified";   // wrong, marked
    offer.claims.paybackYears.value = null; offer.claims.paybackYears.source.check = "unreadable"; // missing, shown as unreadable
    offer.currency.value = null;                                                             // missing, shown as an empty box
    flags.push({ code: "unreadable", field: "annualSavings" }); offer.claims.annualSavings.value = null; // missing, flagged
  });
  const c = summarize([{ id: 1, format: "pdf", rows }]).calibration;
  assert.deepEqual(Object.keys(c.byCheck), CHECK_STATES);
  assert.ok(c.shown.plain.values > 10 && c.shown.plain.correct === c.shown.plain.values - 1, "one wrong value shown as fine");
  // marked: the unverified production, and everything on the flagged battery line (its five values and the two battery totals they feed)
  assert.equal(c.shown.marked.values, 8);
  assert.equal(c.shown.marked.correct, 6, "of which the production and the misread line total are wrong");
  assert.equal(c.byCheck.unverified.values, 1);
  assert.equal(c.byCheck.unverified.correct, 0);
  assert.ok(c.shown.plain.accuracy > c.shown.marked.accuracy, "in this example the marks mean what they say");
  assert.deepEqual([c.missing.total, c.missing.marked], [3, 2]);
});

test("results are also counted by kind of document: text, photos and scans, document sets", () => {
  assert.deepEqual(["pdf", "xlsx", "csv", "photo", "scan", "set"].map(groupOf), ["text", "text", "text", "image", "image", "set"]);
  const s = summarize([{ id: 1, format: "pdf", rows: runRight() }, { id: 2, format: "photo", rows: runRight(({ offer }) => { offer.stated.priceTotal.value = 1; }) }, { id: 3, format: "scan", rows: runRight() }]);
  assert.equal(s.groups.text.samples, 1);
  assert.equal(s.groups.image.samples, 2);
  assert.equal(s.groups.set.samples, 0);
  assert.equal(s.groups.text.accuracy, 1);
  assert.ok(s.groups.image.accuracy < 1);
  assert.equal(s.groups.image.silent, 1);
  const mix = mixOf([{ format: "pdf" }, { format: "photo" }, { format: "scan" }, { format: "set" }]);
  assert.deepEqual([mix.pdf, mix.photo, mix.scan, mix.image, mix.sets], [1, 1, 1, 2, 1]);
});

test("photo, scan and set truth files must list their documents; text files must not", () => {
  const t = (x) => ({ ...structuredClone(template), ...x });
  assert.match(checkTruth(t({ format: "photo" })).join(" | "), /exactly one document/);
  assert.deepEqual(checkTruth(t({ format: "photo", documents: [{ files: ["p1.jpg", "p2.png"] }] })), []);
  assert.match(checkTruth(t({ format: "scan", documents: [{ files: ["offer.pdf"] }] })).join(" | "), /page images/);
  assert.match(checkTruth(t({ format: "scan", documents: [{ files: ["../p1.jpg"] }] })).join(" | "), /file names in the sample folder/);
  assert.match(checkTruth(t({ format: "set", documents: [{ files: ["a.pdf"] }] })).join(" | "), /2 to 6 documents/);
  assert.match(checkTruth(t({ format: "set", documents: [{ files: ["a.pdf"] }, { files: ["b.pdf", "c.pdf"] }], docOf: {} })).join(" | "), /one PDF, Excel or CSV file, or page images/);
  assert.match(checkTruth(t({ format: "set", documents: [{ files: ["a.pdf"] }, { files: ["b.xlsx"] }] })).join(" | "), /docOf must say/);
  const p = checkTruth(t({ format: "set", documents: [{ files: ["a.pdf"] }, { files: ["b.xlsx"] }], docOf: { "stated.priceTotal": 3, "panels.count": 1, lines: [1, 2] } })).join(" | ");
  assert.match(p, /docOf\.stated\.priceTotal must be a document number from 1 to 2/);
  assert.match(p, /docOf\.panels\.count is not a field/);
  assert.match(p, /docOf\.lines must be/);
  assert.match(checkTruth(t({ documents: [{ files: ["a.pdf"] }] })).join(" | "), /only for photo, scan and set/);
  assert.match(checkTruth(t({ format: "docx" })).join(" | "), /format must be one of pdf, xlsx, csv, photo, scan, set/);
  // every line names its maker and model, or says null
  const noModel = structuredClone(template); delete noModel.lines[0].model; noModel.lines[1].maker = 5;
  const q = checkTruth(noModel).join(" | ");
  assert.match(q, /lines\[0\]\.model is missing/);
  assert.match(q, /lines\[1\]\.maker must be text or null/);
});
test("a document set goes through the same merge as the page: where each value was read survives it, and two documents that disagree are marked", () => {
  // the page's own development pair: the invented offer (D1) and its annex (D2), whose total differs
  const read = (doc, variant) => { const m = mockOffer("x.pdf", "pdf", { doc, variant }); return { doc, offer: normalizeOffer(m.offer), flags: m.flags }; };
  const meta = (id) => ({ id, role: "offer", name: "", kind: "pdf", mode: "text", pages: 1, read: true });
  const merged = mergeReadings({ documents: [meta("D1"), meta("D2")], offers: [read("D1", 0), read("D2", 1)] });
  const t = { ...structuredClone(template), format: "set", documents: [{ files: ["offer.pdf"] }, { files: ["annex.pdf"] }], docOf: { "stated.priceTotal": 1, "claims.annualKwh": 1, lines: 1 } };
  t.lines.forEach((l) => { l.maker = null; l.model = null; }); // the invented documents name no models
  assert.deepEqual(checkTruth(t), []);
  const rows = compareSample(t, merged.offer, merged.flags);
  const assoc = rowOf(rows, "documents.association");
  assert.equal(assoc.length, 7, "two values and five lines");
  assert.deepEqual(assoc.filter((r) => r.status !== "correct"), []);
  assert.equal(rowOf(rows, "stated.priceTotal")[0].warned, true, "the two totals disagree: the screen asks which is right");
  assert.deepEqual(summarize([{ id: 1, format: "set", rows }]).silent, []);
});
