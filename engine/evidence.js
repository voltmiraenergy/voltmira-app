/**
 * engine/evidence.js — what a conclusion is allowed to say.
 *
 * Every conclusion VoltMira draws from an offer is an EVIDENCE RECORD with a STATUS, and every input behind it has a GRADE. The
 * status can never be stronger than the weakest input: that is enforced here, in one place, and tested, so no check can talk a
 * typed number up into a verified one.
 *
 *   status        meaning                                                   never means
 *   stated        confirmed in the proposal (or the register): it says it   that the statement is true in the world
 *   validated     a calculation re-done and consistent (arithmetic, units)  that the system is compatible or certified
 *   estimated     a model or assumption-based outcome, with a range         a measured or guaranteed result
 *   incomplete    cannot conclude; lists what is missing and who can say    a pass
 *   incompatible  numbers stated in the proposal or a datasheet contradict   a regulatory finding
 *
 *   grade         where an input came from (strongest first)
 *   datasheet     a manufacturer's value, quoted and confirmed (arrives with the datasheet reader, Session 3)
 *   proposal      stated in the document, its quote found, confirmed by the person
 *   public_data   PVGIS, NASA POWER, a tariff register entry: with source, date and its own verification state
 *   user_entered  typed by the person (including values they copied from a datasheet)
 *   assumption    a named, visible, adjustable VoltMira assumption
 *   derived       computed from other inputs: it takes the weakest of them
 *
 * The colour of a result (outcome: ok, attention, problem) is separate from its status: a sound estimate and an unsound one are both
 * "estimated". A RED outcome ("problem") says something is demonstrably wrong, so it may not rest on an assumption or on data nobody has
 * verified: validateRecord refuses it, and a finding that depends on one can at most ask for clarification ("attention"). Records carry CODES and numbers, never prose, so every language words one finding the same way and a test can pin it.
 *
 * FINDING FIELDS (since 2026-12-11, EVIDENCE_VERSION below). A record may also carry what was found and what was expected, and five
 * judgements that are never free-hand: each comes from a written rule here, so the same record always gets the same answer.
 *   observed     { value | range, unit, from }   what the offer (or the person) says          null when the check compares no single figure
 *   expected     { value | range | max | min, unit, from }   VoltMira's figure or the reference limit
 *   method       how it was checked: read, recalculated, compared_public_data, compared_limit, modelled, public_register, not_checked
 *   confidence   how sure the finding is, in words: high, medium, low, none (confidenceOf)
 *   severity     how much it matters: critical, major, minor, info (severityOf)
 *   review       true when an engineer should look at it (reviewOf)
 * Records saved before these fields existed have none of them and stay valid.
 *
 * Pure; no I/O. Runs in Node and in the browser.
 */

export const EVIDENCE_VERSION = "2026-12-11.1";
export const STATUSES = ["stated", "validated", "estimated", "incomplete", "incompatible"];
export const OUTCOMES = ["ok", "attention", "problem"];
export const GRADES = ["datasheet", "proposal", "public_data", "user_entered", "assumption", "derived"];
export const LEVELS = ["screening", "detailed"];
export const METHODS = ["read", "recalculated", "compared_public_data", "compared_limit", "modelled", "public_register", "not_checked"];
export const CONFIDENCES = ["high", "medium", "low", "none"];
export const SEVERITIES = ["critical", "major", "minor", "info"];

/** Strongest first. A derived input has no strength of its own. */
const STRENGTH = { datasheet: 0, proposal: 1, public_data: 2, user_entered: 3, assumption: 4 };

/** The grade an input counts as: a derived one is the weakest of what it was derived from (unknown provenance counts as an assumption). */
export function effectiveGrade(input) {
  const g = input && input.grade;
  if (g !== "derived") return g in STRENGTH ? g : "assumption";
  const from = Array.isArray(input.from) ? input.from : [];
  if (!from.length) return "assumption";
  return from.map(effectiveGrade).reduce((a, b) => (STRENGTH[b] > STRENGTH[a] ? b : a));
}

/** An input to a conclusion: a value, its unit, where it came from, and (when it came from a document) the page and the printed words. */
export function input(name, value, unit, grade, extra = {}) {
  return { name, value, unit: unit || "", grade, ...extra };
}

/** An input computed from others: `from` are the inputs it was computed from (it takes the weakest of their grades). */
export function derived(name, value, unit, from, extra = {}) {
  return { name, value, unit: unit || "", grade: "derived", from: from.filter(Boolean), ...extra };
}

/** A note on a record (an assumption or a limitation): a wording code and the numbers it mentions. */
export const note = (code, params = {}) => ({ code, params });

/** What a missing input is, who can supply it (the installer, the datasheet, you), and the question it raises. */
export const missing = (item, where, question) => ({ item, where, question: question || null });

const weakest = (inputs) => (inputs.length ? inputs.map(effectiveGrade).reduce((a, b) => (STRENGTH[b] > STRENGTH[a] ? b : a)) : null);

/**
 * The strongest status a set of inputs allows, and whether the request had to be lowered.
 *  - stated:       every input datasheet, proposal or public_data
 *  - validated:    every input datasheet or proposal (or derived from those)
 *  - incompatible: every input datasheet or proposal; shown only by typed or assumed values it is "estimated" with outcome "problem"
 *  - estimated, incomplete: always allowed
 */
export function capStatus(requested, inputs = []) {
  const w = weakest(inputs);
  const s = w == null ? 0 : STRENGTH[w];
  if (requested === "stated" && s > STRENGTH.public_data) return { status: "estimated", capped: true, code: "capped_typed_input" };
  if (requested === "validated" && s > STRENGTH.proposal) return { status: "estimated", capped: true, code: "capped_typed_input" };
  if (requested === "incompatible" && s > STRENGTH.proposal) return { status: "estimated", capped: true, code: w === "assumption" ? "capped_incompatible_unconfirmed" : "capped_incompatible_typed" };
  return { status: requested, capped: false, code: null };
}

/**
 * A complete evidence record. The status is capped by the inputs; an incompatibility shown only by typed values becomes an estimate
 * with outcome "problem" and the limitation `capped_incompatible_typed` ("based on values you typed: check them against the datasheet");
 * one shown by values nobody confirmed becomes an estimate with outcome "attention" and `capped_incompatible_unconfirmed`.
 * @param {object} s
 * @param {string} s.id           stable id of the check, e.g. "doc.arith.total"
 * @param {string} s.dimension    "document" | "energy" | "financial" | "technical" | "evidence" | "price" | "register"
 * @param {string} s.code         the wording key for the finding
 * @param {string} s.status       requested status (capped by the inputs)
 * @param {string} s.outcome      "ok" | "attention" | "problem"
 * @param {string} [s.level]      "screening" (default) or "detailed"
 * @param {object[]} [s.inputs]
 * @param {{id:string, formula:string, parameters?:object}} s.rule
 * @param {object} [s.result]     { value, unit, range:[lo,hi], scenarios:[...], values:[...] ... }
 * @param {{name:string, url?:string, date?:string, verification?:string}[]} [s.sources]
 * @param {{code:string, params?:object}[]} [s.assumptions]
 * @param {{code:string, params?:object}[]} [s.limitations]
 * @param {{item:string, where:string, question:string|null}[]} [s.missing]
 * @param {{code:string, params?:object}[]} [s.questions]  what to ask the installer because of this finding
 */
export function record(s) {
  const inputs = s.inputs || [];
  const cap = capStatus(s.status, inputs);
  const limitations = [...(s.limitations || [])];
  const assumptions = [...(s.assumptions || [])];
  let outcome = s.outcome;
  if (cap.capped) {
    limitations.push(note(cap.code));
    // a conclusion lowered to an estimate rests on values nobody checked against a document: say so
    if (!assumptions.some((a) => a.code === "as_unchecked_values")) assumptions.push(note("as_unchecked_values"));
    // a contradiction shown by values the person typed is reported as a problem to check against the datasheet; one shown by values nobody
    // confirmed is only a request to confirm them
    if (s.status === "incompatible") outcome = cap.code === "capped_incompatible_unconfirmed" ? "attention" : "problem";
  }
  return {
    id: s.id, dimension: s.dimension, code: s.code,
    status: cap.status, outcome, level: s.level || "screening",
    inputs, rule: s.rule, result: s.result || {},
    sources: s.sources || [], assumptions, limitations, missing: s.missing || [], questions: s.questions || [],
  };
}

const isNote = (n) => n && typeof n === "object" && typeof n.code === "string" && n.code !== "";
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

/**
 * Problems in a record: its structure, and the ceiling rules re-checked from what it holds (so a record built by hand, or edited
 * later, cannot claim more than its inputs allow). An empty list means the record is sound.
 */
export function validateRecord(r) {
  const p = [];
  if (!isObj(r)) return ["not an object"];
  for (const k of ["id", "dimension", "code"]) if (typeof r[k] !== "string" || !r[k]) p.push(`${k} is missing`);
  if (!STATUSES.includes(r.status)) p.push("status is not one of the five");
  if (!OUTCOMES.includes(r.outcome)) p.push("outcome is not ok, attention or problem");
  if (!LEVELS.includes(r.level)) p.push("level is not screening or detailed");
  if (!Array.isArray(r.inputs)) p.push("inputs is not a list");
  else r.inputs.forEach((i, n) => {
    if (!isObj(i) || typeof i.name !== "string" || !i.name) p.push(`inputs[${n}] has no name`);
    else if (!GRADES.includes(i.grade)) p.push(`input ${i.name} has no grade`);
    else if (i.grade === "derived" && !(Array.isArray(i.from) && i.from.length)) p.push(`derived input ${i.name} does not say what it was derived from`);
    else if (!("value" in i)) p.push(`input ${i.name} has no value`);
  });
  if (!isObj(r.rule) || typeof r.rule.id !== "string" || !r.rule.id || typeof r.rule.formula !== "string" || !r.rule.formula) p.push("rule needs an id and a formula");
  if (!isObj(r.result)) p.push("result is not an object");
  for (const k of ["sources", "assumptions", "limitations", "missing", "questions"]) if (!Array.isArray(r[k])) p.push(`${k} is not a list`);
  if (Array.isArray(r.questions)) r.questions.forEach((q, n) => { if (!isNote(q)) p.push(`questions[${n}] is not a code`); });
  if (Array.isArray(r.sources)) r.sources.forEach((s, n) => { if (!isObj(s) || typeof s.name !== "string" || !s.name) p.push(`sources[${n}] has no name`); });
  for (const k of ["assumptions", "limitations"]) if (Array.isArray(r[k])) r[k].forEach((n, i) => { if (!isNote(n)) p.push(`${k}[${i}] is not a code`); });
  if (Array.isArray(r.missing)) r.missing.forEach((m, n) => { if (!isObj(m) || typeof m.item !== "string" || typeof m.where !== "string") p.push(`missing[${n}] needs an item and where it can come from`); });

  // the ceiling rules, from what the record holds
  if (Array.isArray(r.inputs) && STATUSES.includes(r.status)) {
    const cap = capStatus(r.status, r.inputs);
    if (cap.capped) p.push(`status ${r.status} is stronger than its inputs allow (${weakest(r.inputs)})`);
  }
  // a red verdict says something is demonstrably wrong: it may not rest on an assumption, or on data nobody has verified
  if (r.outcome === "problem" && Array.isArray(r.inputs)) {
    const unverified = (i) => !!i && (i.verification === "unverified" || (Array.isArray(i.from) && i.from.some(unverified)));
    for (const i of r.inputs) {
      if (i && effectiveGrade(i) === "assumption") p.push(`outcome problem rests on an assumption (${i.name})`);
      else if (unverified(i)) p.push(`outcome problem rests on unverified data (${i.name})`);
    }
  }
  if (r.status === "incomplete" && !(Array.isArray(r.missing) && r.missing.length)) p.push("an incomplete record must list what is missing");
  if (r.status === "incompatible" && !(Array.isArray(r.result && r.result.values) && r.result.values.length >= 2)) p.push("an incompatible record must show both numbers (result.values)");
  if (r.status === "estimated" && !(Array.isArray(r.assumptions) && r.assumptions.length) && !(r.result && (Array.isArray(r.result.range) || Array.isArray(r.result.scenarios)))) p.push("an estimate must carry its assumptions or a range");
  p.push(...findingFieldProblems(r));
  return p;
}

/** The problems of a whole assessment's records, with their ids; empty when every one is sound and ids are unique. */
export function validateRecords(records) {
  const out = [];
  const seen = new Set();
  for (const r of records || []) {
    for (const prob of validateRecord(r)) out.push(`${r && r.id}: ${prob}`);
    if (r && seen.has(r.id)) out.push(`${r.id}: duplicate id`);
    if (r) seen.add(r.id);
  }
  return out;
}

// ---------------------------------------------------------------- finding fields: the written rules

/** An input that is part of the method (a planning band, the direct-use scenarios), not a value about this offer: `basis: "method"`. */
const isMethodInput = (i) => !!i && i.grade === "assumption" && i.basis === "method";
const restsOnUnverified = (i) => !!i && (i.verification === "unverified" || (Array.isArray(i.from) && i.from.some(restsOnUnverified)));

/**
 * How sure a finding is, from what it holds (never chosen by hand):
 *   none    nothing was concluded (status incomplete)
 *   low     it rests on data nobody has verified (a tariff rule not yet confirmed), or on a value about this offer that nobody confirmed
 *   high    a figure read from the document or a datasheet, re-checked (stated, validated, incompatible) and resting only on such figures
 *   medium  everything else: estimates on public data and figures the person typed
 * The method's own named assumptions (`basis: "method"`) do not lower it: every estimate has them, and they are listed on the record.
 */
export function confidenceOf(r) {
  if (!r || r.status === "incomplete") return "none";
  const inputs = Array.isArray(r.inputs) ? r.inputs : [];
  if (inputs.some(restsOnUnverified)) return "low";
  const w = weakest(inputs.filter((i) => !isMethodInput(i)));
  if (w === "assumption") return "low";
  if (["stated", "validated", "incompatible"].includes(r.status) && (w === "datasheet" || w === "proposal")) return "high";
  return "medium";
}

/**
 * Findings that matter more than their colour alone says: asked about first. A finding on this list that asks for clarification is
 * "major"; any other request for clarification is "minor".
 */
export const MAJOR_WHEN_ATTENTION = [
  "arith_lines_off", "arith_total_off", "arith_dc_off", "arith_ac_off", "arith_battery_off", "prod_far_above", "payback_faster", "claim_above_scenarios", "ceiling_exceeded", "layout_count_off",
];

/**
 * How much a finding matters:
 *   info      nothing wrong was found (outcome ok), or nothing could be concluded (status incomplete: it becomes a question instead)
 *   critical  a red finding about the technical side: an electrical limit of the equipment is exceeded
 *   major     any other red finding, or a request for clarification on MAJOR_WHEN_ATTENTION
 *   minor     any other request for clarification
 */
export function severityOf(r) {
  if (!r || r.outcome === "ok" || r.status === "incomplete") return "info";
  if (r.outcome === "problem") return r.dimension === "technical" ? "critical" : "major";
  return MAJOR_WHEN_ATTENTION.includes(r.code) ? "major" : "minor";
}

/** An engineer should look at it: any technical finding that is not fine and not empty, and anything critical. */
export function reviewOf(r) {
  if (!r) return false;
  return severityOf(r) === "critical" || (r.dimension === "technical" && r.status !== "incomplete" && r.outcome !== "ok");
}

const FROM = ["offer", "you", "voltmira", "public_data", "datasheet", "rule"];
function figureProblems(f, name, { limits = false } = {}) {
  if (f == null) return [];
  if (!isObj(f)) return [`${name} is not an object`];
  const p = [];
  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const has = ["value", "range", ...(limits ? ["max", "min"] : [])].filter((k) => f[k] != null);
  if (!has.length) p.push(`${name} holds no figure`);
  if (f.value != null && !isNum(f.value)) p.push(`${name}.value is not a number`);
  if (f.range != null && !(Array.isArray(f.range) && f.range.length === 2 && f.range.every((x) => x == null || isNum(x)))) p.push(`${name}.range is not two numbers`);
  for (const k of ["max", "min"]) if (f[k] != null && !isNum(f[k])) p.push(`${name}.${k} is not a number`);
  if (typeof f.unit !== "string") p.push(`${name}.unit is not text`);
  if (!FROM.includes(f.from)) p.push(`${name}.from is not one of ${FROM.join(", ")}`);
  return p;
}

/** Problems with the finding fields of a record that has them (a record without them, saved before they existed, has none). */
export function findingFieldProblems(r) {
  if (!isObj(r)) return [];
  const p = [];
  if ("method" in r && !METHODS.includes(r.method)) p.push("method is not one of the methods");
  if ("confidence" in r) {
    if (!CONFIDENCES.includes(r.confidence)) p.push("confidence is not high, medium, low or none");
    else if (r.confidence !== confidenceOf(r)) p.push(`confidence ${r.confidence} is not what the rule gives (${confidenceOf(r)})`);
  }
  if ("severity" in r) {
    if (!SEVERITIES.includes(r.severity)) p.push("severity is not critical, major, minor or info");
    else if (r.severity !== severityOf(r)) p.push(`severity ${r.severity} is not what the rule gives (${severityOf(r)})`);
  }
  if ("review" in r && r.review !== reviewOf(r)) p.push(`review ${r.review} is not what the rule gives`);
  p.push(...figureProblems(r.observed, "observed"), ...figureProblems(r.expected, "expected", { limits: true }));
  return p;
}

/**
 * The record with its finding fields: observed, expected and method as the check describes them, and confidence, severity and review
 * from the rules above (a check cannot set those three itself).
 */
export function withFindingFields(r, { observed = null, expected = null, method } = {}) {
  const out = { ...r, observed, expected, method: METHODS.includes(method) ? method : r.status === "incomplete" ? "not_checked" : "modelled" };
  out.confidence = confidenceOf(out);
  out.severity = severityOf(out);
  out.review = reviewOf(out);
  return out;
}

/** Counts by status and by outcome, for the summary line above the results. */
export function tally(records) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const byOutcome = Object.fromEntries(OUTCOMES.map((o) => [o, 0]));
  for (const r of records || []) { byStatus[r.status]++; byOutcome[r.outcome]++; }
  return { byStatus, byOutcome };
}

/**
 * Words no result may use about an offer or an installation: it is a preliminary screening, not a certification. Used by the tests that
 * read every sentence the product can show (the page's dictionary in each language).
 */
export const FORBIDDEN_CLAIMS = {
  en: /\b(certified|certification|certify|guaranteed|approved|compliant|compliance|safe|safely|anonymi[sz]ed|validated on real)\b/i,
  ro: /(?<![\p{L}])(certificat|certificată|certificare|garantat|garantată|aprobat|aprobată|omologat|omologată|anonimizat|anonimizată|în siguranță)(?![\p{L}])/iu,
  ru: /(?<![\p{L}])(сертифицирован\p{L}*|сертификаци\p{L}*|гарантирован\p{L}*|одобрен\p{L}*|утверждён\p{L}*|безопасн\p{L}*|анонимизирован\p{L}*)(?![\p{L}])/iu,
};
