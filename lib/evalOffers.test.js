import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { compareSample, summarize, mixOf, evaluateGate, renderReport, checkTruth, matchLines, truthView, offerView, GATE, FIELDS, SECONDARY, TAXONOMY } from "./evalOffers.js";
import { mockOffer } from "./offerMock.js";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const template = JSON.parse(fs.readFileSync(root + "eval/truth.template.json", "utf8"));
// the invented mock proposal reads exactly as the template says, except that its battery line total was misread on purpose
const fresh = () => { const m = mockOffer(); return { offer: structuredClone(m.offer), flags: structuredClone(m.flags) }; };
const run = (mutate) => { const r = fresh(); mutate && mutate(r); return compareSample(template, r.offer, r.flags); };
const bad = (rows) => rows.filter((r) => r.status !== "correct");
const rowOf = (rows, field) => rows.filter((r) => r.field === field);

test("the template is a valid truth file, and a perfect reading of it is all correct", () => {
  assert.deepEqual(checkTruth(template), []);
  const rows = run();
  assert.deepEqual(bad(rows).map((r) => r.field + ":" + r.status), [], "nothing wrong (the misread line total is not a critical field)");
  assert.ok(rows.length >= 20, "many cases (" + rows.length + ")");
  const s = summarize([{ id: 1, format: "pdf", rows }]);
  assert.equal(s.overall, 1);
  assert.deepEqual(s.silent, []);
  assert.deepEqual(new Set(rows.map((r) => r.field)).has("stated.acKw"), false, "a value the document does not state and the reader did not return is not a case");
});

test("every critical field is compared, and units are normalised before they are", () => {
  const ids = new Set(run().map((r) => r.field));
  for (const [id] of FIELDS) if (!["stated.acKw", "stated.batteryKwhUsable"].includes(id)) assert.ok(ids.has(id), id + " is compared");
  // a panel read as 0.55 kWp is the same 550 Wp
  const rows = run(({ offer }) => { const l = offer.lines[0]; l.unitRating.value = 0.55; l.ratingUnit = "kWp"; });
  assert.deepEqual(bad(rows), []);
});

test("a wrong value with its quote found and no flag is a silent error; one the screen marks is not", () => {
  const silent = run(({ offer }) => { offer.lines[1].quantity.value = 2; offer.lines[1].quantity.source.check = "verified"; });
  assert.deepEqual(bad(silent).map((r) => r.field).sort(), ["inverters.acKw", "inverters.count", "lines.quantity"], "the wrong quantity shows in every field it feeds");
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
  assert.deepEqual(bad(reordered), []);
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
  assert.deepEqual(bad(run(({ offer }) => { offer.terms.payment.reverse(); })), []);
  const rows = run(({ offer }) => { offer.terms.payment[0].pct = 60; });
  assert.equal(rowOf(rows, "payment.pcts")[0].status, "wrong");
});

test("the gate needs enough proposals, enough cases, high accuracy and no silent error", () => {
  const perfect = (n, format) => ({ id: n, format, rows: run() });
  const eight = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => perfect(n, n <= 5 ? "pdf" : "xlsx"));
  const mix = mixOf(eight.map((s) => ({ format: s.format, language: "ro", hasBattery: true, topology: "hybrid" })));
  const g = evaluateGate(summarize(eight), mix);
  assert.equal(g.passed, true, g.reasons.join("; "));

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
  const withSilent = eight.map((s, i) => (i ? s : { ...s, rows: run(({ offer }) => { offer.lines[1].quantity.value = 2; }) }));
  const gs = evaluateGate(summarize(withSilent), mix);
  assert.equal(gs.passed, false);
  assert.ok(gs.reasons.some((r) => /silent/.test(r)));

  // a field below 90 % fails
  const weak = eight.map((s, i) => (i < 2 ? { ...s, rows: run(({ offer }) => { offer.stated.priceTotal.source.check = "quote_only"; offer.stated.priceTotal.value = 1; }) } : s));
  const gw = evaluateGate(summarize(weak), mix);
  assert.equal(gw.passed, false);
  assert.ok(gw.reasons.some((r) => /stated\.priceTotal/.test(r)));
  assert.deepEqual(GATE, { minSamples: 8, minPdf: 4, minXlsx: 2, overall: 0.95, perField: 0.9, minCasesPerField: 3, silentErrors: 0 }, "the thresholds are the ones the plan names");
});

test("the report says PASSED only when the gate is, and holds no text or value from any document", () => {
  const SECRET = "ZZ-SENTINEL-NAME";
  const rows = run(({ offer }) => { offer.lines[0].description = SECRET; offer.lines[0].maker = SECRET; offer.fileName = SECRET + ".pdf"; offer.stated.priceTotal.value = 4242424; });
  const samples = [{ id: 1, format: "pdf", rows }];
  const summary = summarize(samples), mix = mixOf([{ format: "pdf", language: "ro", hasBattery: true, topology: "hybrid" }]);
  const gate = evaluateGate(summary, mix);
  const md = renderReport({ date: "2026-11-04", model: "m", mix, summary, gate, runs: [{ ok: true, ms: 1200, tokensIn: 10, tokensOut: 5 }] });
  assert.match(md, /^Gate: NOT PASSED$/m);
  assert.ok(!/^Gate: PASSED/m.test(md));
  for (const leak of [SECRET, "4242424", "72967.2", "1150.5", "Panou"]) assert.ok(!md.includes(leak), "no " + leak);
  assert.match(md, /Not measured: the independent assessment does not exist yet/);
  assert.match(md, /Cost per proposal: not computed/);
  const passed = renderReport({ date: "d", model: "m", mix, summary, gate: { passed: true, reasons: [] }, runs: [], prices: { in: 5, out: 25 } });
  assert.match(passed, /^Gate: PASSED$/m);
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
