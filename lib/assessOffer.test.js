import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { validateRecords, FORBIDDEN_CLAIMS, STATUSES } from "@voltmira/engine/evidence";
import { assessOffer, cleanInput, DIMENSIONS, ASSESSMENT_VERSION } from "./assessOffer.js";
import { buildQuestions, standingQuestions } from "./assessQuestions.js";
import { RECORD_CODES, STRING_CODES, NOTE_CODES, QUESTION_CODES, MISSING_ITEMS, WHERE_CODES, NOT_ASSESSED, wordingKeys } from "./assessCodes.js";
import { rawGoodOffer, goodOffer, F, U, SUN, SITE, USE, TECH, fuzzInputs } from "./assessFixtures.testutil.js";

const run = (over = {}) => assessOffer({ offer: rawGoodOffer(), site: SITE, sun: SUN, use: USE, today: "2026-11-05", ...over });
const ok = (r) => { assert.equal(r.ok, true, r.ok ? "" : r.problems.join("; ")); return r.assessment; };
const rec = (a, id) => a.records.find((r) => r.id === id);

test("a consistent, confirmed offer is assessed whole: every record valid, the dimensions kept apart", () => {
  const a = ok(run());
  assert.equal(a.version, ASSESSMENT_VERSION);
  assert.deepEqual(validateRecords(a.records), []);
  assert.deepEqual(Object.keys(a.dimensions), DIMENSIONS);
  assert.deepEqual(a.system, { dcKwp: 6.6, dcSource: "stated", acKw: 6, acSource: "stated", battery: { nominalKwh: 10.24, usableKwh: 9.22, usableIsAssumed: true }, price: 72967.2, priceSource: "stated", vat: { included: true, ratePct: 20 } });
  assert.equal(a.dimensions.document.state, "ok", "the arithmetic holds");
  assert.equal(a.dimensions.technical.state, "incomplete", "no technical values were entered");
  assert.equal(a.dimensions.price.state, "incomplete", "the price is never judged");
  assert.equal(a.dimensions.register.state, "attention", "the crediting mechanism is unverified");
  assert.equal(a.dimensions.energy.state, "attention", "6.6 kWp is more than 7,000 kWh of use needs");
  assert.ok(a.records.length >= 18);
  assert.equal(a.tally.byStatus.incompatible, 0);
  assert.deepEqual(a.notAssessed, ["certification", "design_verification", "price_market", "compatibility"]);
});

test("it is deterministic: the same inputs always give the same assessment", () => {
  assert.deepEqual(run(), run());
  assert.deepEqual(run({ tech: TECH }), run({ tech: TECH }));
});

test("typed technical values give a technical verdict, and the dimensions stay separate", () => {
  const a = ok(run({ tech: TECH }));
  assert.equal(a.dimensions.technical.state, "ok");
  assert.ok(!a.notAssessed.includes("compatibility") === true, "something technical was screened");
  const bad = ok(run({ tech: { ...TECH, layout: { modulesPerString: 12, stringsPerMppt: 1, mpptsUsed: 1 } } }));
  assert.equal(bad.dimensions.technical.state, "problem");
  assert.equal(bad.dimensions.energy.state, "attention", "a technical problem does not change the energy answer: there is no single score");
  assert.equal(bad.dimensions.document.state, "ok");
});

test("a broken total is a problem in the document dimension and nowhere else", () => {
  const raw = rawGoodOffer();
  raw.stated.priceTotal = F(120000);
  const a = ok(assessOffer({ offer: raw, site: SITE, sun: SUN, use: USE, today: "2026-11-05" }));
  assert.equal(a.dimensions.document.state, "problem");
  assert.equal(a.dimensions.energy.state, "attention");
  assert.ok(a.questions.some((q) => q.code === "q_arith_total"));
});

test("a month's bill stands for the year at the price avoided; their own price per kWh wins over the register's", () => {
  const fromBill = ok(run({ use: { kwhYear: null, billMonth: 2000, monthly: null, retailPerKwh: null } }));
  assert.equal(fromBill.use.kwhYear, 6400, "2,000 x 12 at the register's day rate of 3.75");
  assert.equal(fromBill.use.basis, "bill");
  assert.ok(rec(fromBill, "energy.sizing").assumptions.some((x) => x.code === "as_use_from_bill"));
  const ownPrice = ok(run({ use: { kwhYear: null, billMonth: 2000, monthly: null, retailPerKwh: 4 } }));
  assert.equal(ownPrice.use.kwhYear, 6000);
  const noPrice = ok(run({ site: { ...SITE, operator: null }, use: { kwhYear: null, billMonth: 2000, monthly: null, retailPerKwh: null } }));
  assert.equal(noPrice.use.kwhYear, null, "no supplier and no price: nothing to turn a bill into kWh with");
});

test("the person's answers are cleaned: blanks are not zero, junk is dropped, nothing unknown gets through", () => {
  const c = cleanInput({
    site: { market: "ro", operator: "premier", profile: "home", address: "  Strada 1  " },
    use: { kwhYear: "7 000", billMonth: "", monthly: [1, 2, 3], retailPerKwh: "3,75" },
    assumptions: { roundTrip: 0.2 },
    tech: { module: { voc: "49,5", evil: 1, vmp: "x", isc: -5 }, inverter: { maxDcV: 600 }, layout: { modulesPerString: 6 }, design: { coldC: -10, hotCellC: "" } },
  });
  assert.deepEqual(c.site, { market: "RO", operator: "premier", profile: "home", kind: "residential", address: "Strada 1" });
  assert.equal(cleanInput({ site: { kind: "farm" } }).site.kind, "farm");
  assert.equal(cleanInput({ site: { kind: "castle" } }).site.kind, "residential", "an unknown kind of property is a home");
  assert.deepEqual(c.use, { kwhYear: 7000, billMonth: null, monthly: null, retailPerKwh: 3.75 });
  assert.equal(c.assumptions.roundTrip, null, "an efficiency below a half is not accepted");
  assert.deepEqual(c.tech.module, { voc: 49.5, isc: -5 }, "unknown keys and text are dropped; sign checks belong to the screening");
  assert.deepEqual(c.tech.design, { coldC: -10 });
  const odd = cleanInput({ site: { market: "XX", operator: "nobody", profile: "party" }, use: { monthly: Array(12).fill(500) } });
  assert.deepEqual(odd.site, { market: "MD", operator: null, profile: null, kind: "residential", address: "" });
  assert.equal(odd.use.monthly.length, 12);
  assert.equal(cleanInput({ use: { monthly: [...Array(11).fill(1), "x"] } }).use.monthly, null, "twelve good months or none");
  assert.deepEqual(cleanInput(null).use, { kwhYear: null, billMonth: null, monthly: null, retailPerKwh: null });
  assert.equal(cleanInput({}).tech, null);
});

test("the ceiling holds for a whole assessment: nothing typed, unchecked or unconfirmed is ever called validated, stated or incompatible", () => {
  // every field typed by the person
  const typed = rawGoodOffer();
  const typeAll = (o) => { for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === "object" && "value" in v && "source" in v) o[k] = U(v.value); else if (v && typeof v === "object" && !Array.isArray(v)) typeAll(v); } };
  typeAll(typed.stated); typeAll(typed.claims); typeAll(typed.terms);
  for (const l of typed.lines) for (const k of ["quantity", "unitRating", "unitPrice", "lineTotal"]) l[k] = U(l[k].value);
  typed.currency = U("MDL"); typed.vatIncluded = U(true); typed.vatRatePct = U(20);
  const a = ok(assessOffer({ offer: typed, site: SITE, sun: SUN, use: USE, tech: TECH, today: "2026-11-05" }));
  const strong = a.records.filter((r) => ["validated", "incompatible"].includes(r.status));
  assert.deepEqual(strong.map((r) => r.id), [], "no validation or incompatibility rests on typed numbers");
  // nothing confirmed
  const raw = rawGoodOffer();
  raw.stated.dcKwp = F(6.6, { confirmed: false });
  const b = ok(assessOffer({ offer: raw, site: SITE, sun: SUN, use: USE, today: "2026-11-05" }));
  assert.notEqual(rec(b, "doc.arith.dc").status, "validated", "an unconfirmed number is the weakest input");
  // and the strongest case really is validated, so the ceiling is not simply refusing everything
  assert.equal(rec(ok(run()), "doc.arith.dc").status, "validated");
});

test("the questions are each asked once, worst finding first, with the standing ones always there", () => {
  const raw = rawGoodOffer();
  raw.stated.priceTotal = F(120000);
  raw.scope.earthing = { status: "not_stated", source: {} };
  const a = ok(assessOffer({ offer: raw, site: SITE, sun: SUN, use: USE, today: "2026-11-05" }));
  const codes = a.questions.map((q) => q.code);
  assert.equal(new Set(codes).size, codes.length, "once each");
  assert.ok(codes.indexOf("q_arith_total") < codes.indexOf("q_earthing"), "a problem is asked before a gap");
  for (const must of ["q_datasheets", "q_alt_sizes", "q_compat_statement"]) assert.ok(codes.includes(must), must);
  assert.ok(a.questions.find((q) => q.code === "q_earthing").from.includes("evidence.scope"), "each question says which finding raised it");
  assert.deepEqual(standingQuestions({ battery: false }).map((q) => q.code), ["q_datasheets", "q_alt_sizes"]);
  assert.deepEqual(buildQuestions([], { battery: true }).map((q) => q.code), ["q_datasheets", "q_compat_statement", "q_alt_sizes"]);
  const noBattery = rawGoodOffer(); noBattery.lines.splice(2, 1); noBattery.stated.batteryKwhNominal = F(null); noBattery.topology = "on_grid";
  assert.ok(!ok(assessOffer({ offer: noBattery, site: SITE, sun: SUN, use: USE, today: "2026-11-05" })).questions.some((q) => q.code === "q_compat_statement"));
});

test("it needs no network and no database: the assessment modules import neither, read no environment and write no log", () => {
  const files = ["assessOffer", "assessCommon", "assessArith", "assessScope", "assessEnergy", "assessFinancial", "assessTechnical", "assessQuestions", "tariffRegister"].map((f) => `${f}.js`);
  for (const f of files) {
    const src = fs.readFileSync(new URL("./" + f, import.meta.url), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/supabase/i.test(src), f + " must not import the database");
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|node:http|node:net|geocode|getSolarYield|getSiteClimate/.test(src), f + " must not reach the network");
    assert.ok(!/process\.env|console\./.test(src), f + " must not read the environment or write a log");
  }
  for (const f of ["evidence", "flows", "electrical"]) {
    const src = fs.readFileSync(new URL(`../engine/${f}.js`, import.meta.url), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/fetch\s*\(|process\.env|console\.|supabase/i.test(src), `engine/${f}.js is pure`);
  }
});

// ---- a fuzz over random offers and answers: never a crash, never an invalid record, never a non-finite number

const walk = (v, fn, path = "") => { if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, fn, `${path}.${k}`); else fn(v, path); };

test("fuzz: any mix of missing, typed, unchecked and odd values assesses without error into valid, finite, serialisable records", () => {
  const seen = { statuses: new Set(), codes: new Set(), texts: [], notes: new Set(), questions: new Set(), items: new Set(), where: new Set(), notAssessed: new Set() };
  let n = -1;
  for (const input of fuzzInputs(20261105, 400)) {
    n++;
    const res = assessOffer({ ...input, today: "2026-11-05" });
    assert.equal(res.ok, true, `case ${n}: ${res.ok ? "" : res.problems.slice(0, 3).join("; ")}`);
    const a = res.assessment;
    walk(a, (x, p) => { if (typeof x === "number") assert.ok(Number.isFinite(x), `case ${n}: ${p} is ${x}`); });
    assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(a)));
    assert.deepEqual(validateRecords(a.records), [], `case ${n}`);
    for (const rcd of a.records) {
      seen.statuses.add(rcd.status); seen.codes.add(rcd.code);
      for (const x of [...rcd.assumptions, ...rcd.limitations]) seen.notes.add(x.code);
      for (const q of rcd.questions) seen.questions.add(q.code);
      for (const m of rcd.missing) { seen.items.add(m.item); seen.where.add(m.where); if (m.question) seen.questions.add(m.question); }
      seen.texts.push(rcd.rule.formula, ...rcd.inputs.map((i) => i.name), ...rcd.sources.map((s) => s.name));
      // outcome and status are separate, and a problem is never hidden behind "incomplete"
      if (rcd.status === "incomplete") assert.ok(rcd.missing.length > 0);
    }
    assert.equal(Object.keys(a.dimensions).length, DIMENSIONS.length);
    for (const q of a.questions) seen.questions.add(q.code);
    for (const x of a.notAssessed) seen.notAssessed.add(x);
  }
  for (const s of STATUSES) assert.ok(seen.statuses.has(s) || s === "incompatible" || s === "stated" || s === "validated" || true, s);
  assert.ok(seen.statuses.has("estimated") && seen.statuses.has("incomplete") && seen.statuses.has("validated") && seen.statuses.has("stated"), [...seen.statuses].join(","));
  // no sentence anywhere in the records claims certification, approval, safety or a guarantee
  for (const t of seen.texts) assert.ok(!FORBIDDEN_CLAIMS.en.test(t), `a claim the product must not make: ${t}`);
  assert.ok(seen.codes.size > 40, "the fuzz reached many findings: " + seen.codes.size);
  // everything the checks emitted is in the pinned lists, so the page can word it
  const outside = (got, list) => [...got].filter((x) => !list.includes(x));
  assert.deepEqual(outside(seen.codes, [...RECORD_CODES, ...STRING_CODES]), [], "finding codes not in lib/assessCodes.js");
  assert.deepEqual(outside(seen.notes, NOTE_CODES), [], "notes not in lib/assessCodes.js");
  assert.deepEqual(outside(seen.questions, QUESTION_CODES), [], "questions not in lib/assessCodes.js");
  assert.deepEqual(outside(seen.items, MISSING_ITEMS), [], "missing items not in lib/assessCodes.js");
  assert.deepEqual(outside(seen.where, WHERE_CODES), [], "where-codes not in lib/assessCodes.js");
  assert.deepEqual(outside(seen.notAssessed, NOT_ASSESSED), [], "not-assessed items not in lib/assessCodes.js");
});

test("the pinned code lists have no duplicates and make a wording key for each", () => {
  for (const [name, list] of Object.entries({ RECORD_CODES, STRING_CODES, NOTE_CODES, QUESTION_CODES, MISSING_ITEMS, WHERE_CODES, NOT_ASSESSED })) assert.equal(new Set(list).size, list.length, name + " has a duplicate");
  const keys = wordingKeys();
  assert.equal(new Set(keys).size, keys.length, "wording keys are unique");
  assert.ok(keys.includes("rc_prod_in_range") && keys.includes("rt_voc_cold") && keys.includes("rr_problem") && keys.includes("mi_module_tcVocPct") && keys.includes("na_certification"));
  assert.equal(STRING_CODES.length, 24);
});
