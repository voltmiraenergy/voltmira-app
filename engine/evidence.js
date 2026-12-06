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
 * Pure; no I/O. Runs in Node and in the browser.
 */

export const STATUSES = ["stated", "validated", "estimated", "incomplete", "incompatible"];
export const OUTCOMES = ["ok", "attention", "problem"];
export const GRADES = ["datasheet", "proposal", "public_data", "user_entered", "assumption", "derived"];
export const LEVELS = ["screening", "detailed"];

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
