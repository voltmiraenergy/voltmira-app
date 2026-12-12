import { test } from "node:test";
import assert from "node:assert/strict";
import { STATUSES, OUTCOMES, GRADES, effectiveGrade, input, derived, note, missing, capStatus, record, validateRecord, validateRecords, tally, FORBIDDEN_CLAIMS, METHODS, CONFIDENCES, SEVERITIES, MAJOR_WHEN_ATTENTION, confidenceOf, severityOf, reviewOf, findingFieldProblems, withFindingFields } from "./evidence.js";

const good = () => record({
  id: "doc.arith.total", dimension: "document", code: "arith_total_ok", status: "validated", outcome: "ok",
  inputs: [input("lines total", 60806, "MDL", "proposal", { page: 1, quote: "Total fara TVA: 60.806,00 lei" }), input("stated total", 60806, "MDL", "proposal")],
  rule: { id: "arith.sum", formula: "sum(lineTotal) = priceTotal", parameters: { tolerance: 0.005 } },
  result: { value: 0, unit: "MDL" },
});

test("the five statuses, the three outcomes and the grades are exactly the plan's", () => {
  assert.deepEqual(STATUSES, ["stated", "validated", "estimated", "incomplete", "incompatible"]);
  assert.deepEqual(OUTCOMES, ["ok", "attention", "problem"]);
  assert.deepEqual(GRADES, ["datasheet", "proposal", "public_data", "user_entered", "assumption", "derived"]);
});

test("a derived input is as strong as the weakest thing it was derived from", () => {
  const ds = input("a", 1, "", "datasheet"), pr = input("b", 1, "", "proposal"), pub = input("c", 1, "", "public_data"), typed = input("d", 1, "", "user_entered"), asm = input("e", 1, "", "assumption");
  assert.equal(effectiveGrade(ds), "datasheet");
  assert.equal(effectiveGrade(derived("x", 1, "", [ds, pr])), "proposal");
  assert.equal(effectiveGrade(derived("x", 1, "", [pr, pub])), "public_data");
  assert.equal(effectiveGrade(derived("x", 1, "", [pr, typed])), "user_entered");
  assert.equal(effectiveGrade(derived("x", 1, "", [typed, asm])), "assumption");
  assert.equal(effectiveGrade(derived("y", 1, "", [derived("x", 1, "", [pr, asm]), ds])), "assumption", "nested");
  assert.equal(effectiveGrade({ name: "z", grade: "derived" }), "assumption", "unknown provenance is the weakest");
  assert.equal(effectiveGrade({ name: "z", grade: "from the internet" }), "assumption", "an unknown grade is the weakest too");
});

test("the ceiling: the status a set of inputs allows", () => {
  const g = (grade) => [input("v", 1, "", grade)];
  const cases = [
    // [requested, grade of the only input, expected status, capped]
    ["validated", "datasheet", "validated", false], ["validated", "proposal", "validated", false],
    ["validated", "public_data", "estimated", true], ["validated", "user_entered", "estimated", true], ["validated", "assumption", "estimated", true],
    ["stated", "datasheet", "stated", false], ["stated", "proposal", "stated", false], ["stated", "public_data", "stated", false],
    ["stated", "user_entered", "estimated", true], ["stated", "assumption", "estimated", true],
    ["incompatible", "datasheet", "incompatible", false], ["incompatible", "proposal", "incompatible", false],
    ["incompatible", "public_data", "estimated", true], ["incompatible", "user_entered", "estimated", true], ["incompatible", "assumption", "estimated", true],
    ["estimated", "assumption", "estimated", false], ["incomplete", "assumption", "incomplete", false],
  ];
  for (const [req, grade, want, capped] of cases) {
    const c = capStatus(req, g(grade));
    assert.equal(c.status, want, `${req} on ${grade}`);
    assert.equal(c.capped, capped, `${req} on ${grade}: capped`);
  }
  // one weak input among strong ones decides
  assert.equal(capStatus("validated", [input("a", 1, "", "proposal"), input("b", 1, "", "datasheet"), input("c", 1, "", "user_entered")]).status, "estimated");
  // no inputs: nothing weakens the claim (an incomplete or a pure statement)
  assert.equal(capStatus("stated", []).status, "stated");
});

test("a typed value is never promoted: validated becomes an estimate, and says why", () => {
  const r = record({
    id: "doc.arith.dc", dimension: "document", code: "arith_dc_ok", status: "validated", outcome: "ok",
    inputs: [input("panels", 12, "", "user_entered"), input("rating", 550, "Wp", "proposal")],
    rule: { id: "arith.dc", formula: "n x Wp = kWp" }, result: { value: 6.6, unit: "kWp" }, assumptions: [note("as_typed")],
  });
  assert.equal(r.status, "estimated");
  assert.ok(r.limitations.some((l) => l.code === "capped_typed_input"));
  assert.deepEqual(validateRecord(r), []);
});

test("an incompatibility shown only by typed values is an estimate with outcome problem and a plain limitation", () => {
  const typed = record({
    id: "tech.string.cold_voc", dimension: "technical", code: "string_voc_exceeds", status: "incompatible", outcome: "problem",
    inputs: [input("Voc", 49.5, "V", "user_entered"), input("max DC", 1000, "V", "user_entered")],
    rule: { id: "string.voc_cold", formula: "N x Voc(T) <= Vmax" }, result: { values: [1030, 1000], unit: "V" }, assumptions: [note("as_typed")],
  });
  assert.equal(typed.status, "estimated");
  assert.equal(typed.outcome, "problem");
  assert.ok(typed.limitations.some((l) => l.code === "capped_incompatible_typed"));
  // the same numbers stated in the proposal are an incompatibility
  const stated = record({
    id: "tech.string.cold_voc", dimension: "technical", code: "string_voc_exceeds", status: "incompatible", outcome: "problem",
    inputs: [input("Voc", 49.5, "V", "datasheet"), input("max DC", 1000, "V", "proposal")],
    rule: { id: "string.voc_cold", formula: "N x Voc(T) <= Vmax" }, result: { values: [1030, 1000], unit: "V" },
  });
  assert.equal(stated.status, "incompatible");
  assert.deepEqual(validateRecord(stated), []);
});

test("a contradiction shown only by values nobody confirmed is a request to confirm them, not a problem", () => {
  const unconfirmed = record({
    id: "doc.arith.lines", dimension: "document", code: "arith_lines_off", status: "incompatible", outcome: "problem",
    inputs: [input("quantity (L4)", 10, "", "assumption"), input("unit price (L4)", 100, "", "proposal")],
    rule: { id: "arith.line", formula: "quantity x unit price = line total" }, result: { values: [1000, 900], unit: "MDL" },
  });
  assert.equal(unconfirmed.status, "estimated");
  assert.equal(unconfirmed.outcome, "attention", "an unconfirmed number cannot carry a red verdict");
  assert.ok(unconfirmed.limitations.some((l) => l.code === "capped_incompatible_unconfirmed"));
  assert.ok(!unconfirmed.limitations.some((l) => l.code === "capped_incompatible_typed"), "and it is not described as typed");
  assert.deepEqual(validateRecord(unconfirmed), []);
  assert.equal(capStatus("incompatible", [input("v", 1, "", "assumption")]).code, "capped_incompatible_unconfirmed");
  assert.equal(capStatus("incompatible", [input("v", 1, "", "user_entered")]).code, "capped_incompatible_typed");
});

test("a red outcome may not rest on an assumption or on data nobody verified", () => {
  const base = { id: "fin.ceiling", dimension: "financial", code: "ceiling_exceeded", status: "estimated", outcome: "problem", rule: { id: "fin.ceiling", formula: "ceiling = production x price" }, result: { value: 1 }, assumptions: [note("as_x")] };
  const firm = record({ ...base, inputs: [input("claimed saving", 50000, "MDL", "proposal"), input("highest retail price", 4.5, "MDL/kWh", "public_data", { verification: "verified" })] });
  assert.equal(firm.outcome, "problem");
  assert.deepEqual(validateRecord(firm), [], "firm inputs, verified data: it may be red");
  const assumed = record({ ...base, inputs: [input("claimed saving", 50000, "MDL", "proposal"), input("direct share", 0.35, "", "assumption")] });
  assert.match(validateRecord(assumed).join(" | "), /outcome problem rests on an assumption \(direct share\)/);
  const unverified = record({ ...base, inputs: [input("claimed saving", 50000, "MDL", "proposal"), input("highest retail price", 4.5, "MDL/kWh", "public_data", { verification: "unverified" })] });
  assert.match(validateRecord(unverified).join(" | "), /outcome problem rests on unverified data \(highest retail price\)/);
  const inherited = record({ ...base, inputs: [derived("value", 1, "", [input("price", 1, "", "public_data", { verification: "unverified" })])] });
  assert.match(validateRecord(inherited).join(" | "), /unverified data/, "a derived input inherits what it came from");
  const derivedAssumed = record({ ...base, inputs: [derived("value", 1, "", [input("share", 1, "", "assumption")])] });
  assert.match(validateRecord(derivedAssumed).join(" | "), /rests on an assumption/);
  // lowered to a request, the same record is sound
  assert.deepEqual(validateRecord(record({ ...base, outcome: "attention", inputs: [input("direct share", 0.35, "", "assumption")] })), []);
  // typed values may carry it (the electrical screening says so beside it)
  assert.deepEqual(validateRecord(record({ ...base, inputs: [input("Voc", 49.5, "V", "user_entered")] })), []);
});

test("a sound record validates; each defect is named", () => {
  assert.deepEqual(validateRecord(good()), []);
  const p = (mutate) => { const r = good(); mutate(r); return validateRecord(r).join(" | "); };
  assert.match(p((r) => { r.id = ""; }), /id is missing/);
  assert.match(p((r) => { r.status = "certified"; }), /status is not one of the five/);
  assert.match(p((r) => { r.outcome = "green"; }), /outcome/);
  assert.match(p((r) => { r.level = "final"; }), /level/);
  assert.match(p((r) => { r.inputs[0].grade = "trust me"; }), /no grade/);
  assert.match(p((r) => { delete r.inputs[0].value; }), /no value/);
  assert.match(p((r) => { r.inputs.push({ name: "d", grade: "derived", value: 1 }); }), /does not say what it was derived from/);
  assert.match(p((r) => { r.rule = { id: "x" }; }), /rule needs an id and a formula/);
  assert.match(p((r) => { r.sources = [{ url: "x" }]; }), /sources\[0\] has no name/);
  assert.match(p((r) => { r.limitations = ["free text"]; }), /limitations\[0\] is not a code/);
  assert.match(p((r) => { r.missing = [{ item: "x" }]; }), /missing\[0\]/);
  assert.match(p((r) => { r.missing = "none"; }), /missing is not a list/);
  assert.equal(validateRecord(null)[0], "not an object");
});

test("a record edited or built by hand cannot claim more than its inputs allow", () => {
  const r = good();
  r.inputs[0].grade = "user_entered";
  assert.match(validateRecord(r).join(" | "), /stronger than its inputs allow/);
  const incomplete = { ...good(), status: "incomplete", missing: [] };
  assert.match(validateRecord(incomplete).join(" | "), /must list what is missing/);
  assert.deepEqual(validateRecord({ ...incomplete, missing: [missing("module_voc", "datasheet", "q_tech_params")] }), []);
  const inc = { ...good(), status: "incompatible" };
  assert.match(validateRecord(inc).join(" | "), /both numbers/);
  const est = { ...good(), status: "estimated", assumptions: [], result: { value: 1 } };
  assert.match(validateRecord(est).join(" | "), /assumptions or a range/);
  assert.deepEqual(validateRecord({ ...est, result: { range: [1, 2] } }), []);
  assert.deepEqual(validateRecord({ ...est, assumptions: [note("as_flat_use")] }), []);
});

test("ids are unique across an assessment, and the tally counts statuses and outcomes", () => {
  const a = good(), b = { ...good(), id: "doc.arith.dc", status: "estimated", outcome: "attention", assumptions: [note("x")] };
  assert.deepEqual(validateRecords([a, b]), []);
  assert.match(validateRecords([a, a]).join(" | "), /duplicate id/);
  const t = tally([a, b]);
  assert.equal(t.byStatus.validated, 1);
  assert.equal(t.byStatus.estimated, 1);
  assert.equal(t.byOutcome.ok, 1);
  assert.equal(t.byOutcome.attention, 1);
});

test("the claims no result may make are caught in English, Romanian and Russian, and a warranty is not one", () => {
  for (const s of ["The system is certified", "Installation approved", "This is compliant", "A guaranteed saving", "It is safe"]) assert.match(s, FORBIDDEN_CLAIMS.en, s);
  for (const s of ["Instalația este certificată", "Aprobat de operator", "Economie garantată"]) assert.match(s, FORBIDDEN_CLAIMS.ro, s);
  for (const s of ["Система сертифицирована", "Одобрено оператором", "Гарантированная экономия", "Это безопасно"]) assert.match(s, FORBIDDEN_CLAIMS.ru, s);
  for (const s of ["Warranty: 12 years", "Garanție: 12 ani", "Гарантия: 12 лет", "validated sums"]) for (const re of Object.values(FORBIDDEN_CLAIMS)) assert.doesNotMatch(s, re, s);
});

// ---------------------------------------------------------------- finding fields (Phase 1)

test("the finding vocabularies are the plan's", () => {
  assert.deepEqual(CONFIDENCES, ["high", "medium", "low", "none"]);
  assert.deepEqual(SEVERITIES, ["critical", "major", "minor", "info"]);
  assert.ok(METHODS.includes("not_checked") && METHODS.includes("recalculated") && METHODS.includes("compared_limit"));
});

test("confidence comes from the record: none when empty, low on an assumption or unverified data, high on re-checked document figures", () => {
  assert.equal(confidenceOf(good()), "high", "two document figures, re-added");
  assert.equal(confidenceOf({ ...good(), status: "incomplete", outcome: "attention" }), "none");
  const typed = record({ ...good(), inputs: [input("t", 1, "", "user_entered")] });
  assert.equal(confidenceOf(typed), "medium", "a typed value is neither high nor low");
  const pub = record({ id: "e", dimension: "energy", code: "c", status: "estimated", outcome: "ok", inputs: [input("yield", 1200, "kWh/kWp", "public_data"), input("p", 6.6, "kWp", "proposal")], rule: { id: "r" } });
  assert.equal(confidenceOf(pub), "medium", "an estimate on public data");
  const asm = record({ ...pub, inputs: [input("guess", 1, "", "assumption"), input("p", 6.6, "kWp", "proposal")] });
  assert.equal(confidenceOf(asm), "low", "an estimate resting on an assumption about this offer");
  const method = record({ ...pub, inputs: [input("band", 0.1, "", "assumption", { basis: "method" }), input("p", 6.6, "kWp", "proposal")] });
  assert.equal(confidenceOf(method), "medium", "the method's own band does not lower it");
  const unverified = record({ ...pub, inputs: [input("tariff", 2.5, "MDL/kWh", "public_data", { verification: "unverified" })] });
  assert.equal(confidenceOf(unverified), "low", "a rule nobody verified");
  const deep = record({ ...pub, inputs: [derived("x", 1, "", [input("p", 1, "", "proposal"), input("tariff", 2.5, "", "public_data", { verification: "unverified" })])] });
  assert.equal(confidenceOf(deep), "low", "found inside a derived input too");
});

test("severity follows the written table, and only an engineer-grade finding asks for review", () => {
  const base = { id: "x", dimension: "financial", code: "anything", status: "estimated", inputs: [] };
  assert.equal(severityOf({ ...base, outcome: "ok" }), "info");
  assert.equal(severityOf({ ...base, outcome: "attention", status: "incomplete" }), "info");
  assert.equal(severityOf({ ...base, outcome: "attention" }), "minor");
  for (const code of MAJOR_WHEN_ATTENTION) assert.equal(severityOf({ ...base, code, outcome: "attention" }), "major", code);
  assert.equal(severityOf({ ...base, outcome: "problem" }), "major");
  assert.equal(severityOf({ ...base, dimension: "technical", outcome: "problem", status: "incompatible" }), "critical");
  assert.equal(reviewOf({ ...base, dimension: "technical", outcome: "problem", status: "incompatible" }), true);
  assert.equal(reviewOf({ ...base, dimension: "technical", outcome: "attention" }), true, "a technical doubt goes to an engineer");
  assert.equal(reviewOf({ ...base, dimension: "technical", outcome: "attention", status: "incomplete" }), false, "an empty check asks the person, not an engineer");
  assert.equal(reviewOf({ ...base, dimension: "technical", outcome: "ok" }), false);
  assert.equal(reviewOf({ ...base, outcome: "problem" }), false, "a red money finding is major, not an engineering question");
});

test("finding fields: a record without them (saved before) still validates; with them they must be the rules' own", () => {
  assert.deepEqual(validateRecord(good()), [], "old shape");
  const f = withFindingFields(good(), { observed: { value: 60806, unit: "MDL", from: "offer" }, expected: { value: 60806, unit: "MDL", from: "voltmira" }, method: "recalculated" });
  assert.deepEqual(validateRecord(f), []);
  assert.equal(f.confidence, "high"); assert.equal(f.severity, "info"); assert.equal(f.review, false);
  assert.match(validateRecord({ ...f, severity: "critical" }).join(";"), /severity critical is not what the rule gives/);
  assert.match(validateRecord({ ...f, confidence: "low" }).join(";"), /confidence low is not what the rule gives/);
  assert.match(validateRecord({ ...f, review: true }).join(";"), /review true is not what the rule gives/);
  assert.match(validateRecord({ ...f, method: "guessed" }).join(";"), /method is not one of the methods/);
  assert.match(findingFieldProblems({ ...f, observed: { value: "60806", unit: "MDL", from: "offer" } }).join(";"), /observed.value is not a number/);
  assert.match(findingFieldProblems({ ...f, observed: { unit: "MDL", from: "offer" } }).join(";"), /observed holds no figure/);
  assert.match(findingFieldProblems({ ...f, expected: { value: 1, unit: "MDL", from: "somewhere" } }).join(";"), /expected.from/);
  assert.match(findingFieldProblems({ ...f, expected: { range: [1], unit: "MDL", from: "rule" } }).join(";"), /expected.range is not two numbers/);
  assert.deepEqual(findingFieldProblems({ ...f, expected: { max: 600, unit: "V", from: "rule" } }), [], "a limit is a figure for expected");
  assert.match(findingFieldProblems({ ...f, observed: { max: 600, unit: "V", from: "rule" } }).join(";"), /observed holds no figure/, "but not for observed");
  assert.deepEqual(findingFieldProblems({ ...f, observed: null, expected: null }), [], "a check that compares no figure says so with null");
});

test("a check cannot set its own confidence, severity or review: withFindingFields recomputes them", () => {
  const forged = { ...good(), confidence: "high", severity: "info", review: false, status: "incomplete", outcome: "attention" };
  const f = withFindingFields(forged, {});
  assert.equal(f.confidence, "none"); assert.equal(f.method, "not_checked");
  assert.equal(withFindingFields(good(), { method: "made_up" }).method, "modelled", "an unknown method is not kept");
});
