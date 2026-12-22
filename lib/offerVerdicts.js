// lib/offerVerdicts.js — the seven areas of an offer's check, each with one of five labels set by a written rule table, and the
// completeness table (item, status, explanation). Codes and numbers only; the page words them.
//
// AREAS. Every finding belongs to exactly one area (AREA_OF by check, then by dimension for a check added later):
//   document      document quality: whether the offer's own numbers agree with each other (and with the other documents added)
//   production    what the roof should make against what the offer promises
//   fit           fit to your use: how the system matches your consumption, and what works in a power cut
//   financial     financial assumptions: tariff, value, payback, the offer's money promises, the battery's money, the price facts
//   completeness  what a complete offer states (scope of work, warranties, payment, validity, the installer)
//   equipment     equipment documentation: each part named, and the maker's datasheet behind it
//   technical     the electrical screening (strings, inputs, AC current, DC/AC), protection, battery and inverter together
//
// LABELS, from the area's findings, first row that matches (LABEL_RULES; the same table is in docs/engineering/methods.md):
//   1 insufficient   nothing in the area could be concluded (no finding, or every one incomplete)
//   2 inconsistent   a finding is red: a contradiction shown with figures that rest on no assumption (engine/evidence.js refuses a red otherwise)
//   3 clarify        a finding asks for clarification, or (document quality) two documents disagree on a value nobody chose
//   4 insufficient   the area's main check could not be made (MAIN below), even though other findings could
//   5 consistent     nothing wrong was found, but some findings could not be concluded or rest on low confidence (an unverified rule,
//                    an unconfirmed value)
//   6 verified       every finding concluded, every one is fine, none on low confidence: "verified with the data available", never more
// A label is never better than the worst finding in its area, and the sheet's headline is never better than the worst label
// (lib/offerHeadline.js uses LABEL_WORSE). Critical findings come first everywhere (bySeverity).
import { severityOf, confidenceOf } from "@voltmira/engine/evidence";
import { SCOPE_ITEMS } from "./offerModel.js";

export const VERDICTS_VERSION = "2026-12-13.1";
/** Order on the sheet: what matters most to a buyer first, the technical screening last (it needs datasheets most offers lack). */
export const AREAS = ["document", "production", "fit", "financial", "completeness", "equipment", "technical"];
export const LABELS = ["verified", "consistent", "clarify", "inconsistent", "insufficient"];
/** How bad a label looks, for "never better than the worst": a higher number is worse. */
export const LABEL_WORSE = { verified: 0, consistent: 1, insufficient: 2, clarify: 3, inconsistent: 4 };
export const LABEL_RULES = [
  { n: 1, label: "insufficient", rule: "nothing_concluded" },
  { n: 2, label: "inconsistent", rule: "any_problem" },
  { n: 3, label: "clarify", rule: "any_attention" },
  { n: 4, label: "insufficient", rule: "main_unchecked" },
  { n: 5, label: "consistent", rule: "some_unchecked" },
  { n: 5, label: "consistent", rule: "low_confidence" },
  { n: 6, label: "verified", rule: "all_fine" },
];

const AREA_OF = {
  "energy.dcac": "technical",
  "energy.production": "production", "energy.clipping": "production",
  "energy.sizing": "fit", "fin.flows": "fit", "outage.behaviour": "fit",
  "evidence.equipment": "equipment", "evidence.documentation": "equipment",
  "evidence.scope": "completeness", "evidence.terms": "completeness", "terms.advance": "completeness", "terms.validity": "completeness", "evidence.installer": "completeness",
};
const BY_DIMENSION = { document: "document", energy: "production", financial: "financial", register: "financial", price: "financial", outage: "fit", evidence: "completeness", technical: "technical" };
/** The area a finding belongs to. */
export const areaOf = (r) => AREA_OF[r.id] || BY_DIMENSION[r.dimension] || "completeness";

/** The check an area cannot be judged without: rule 4. */
const MAIN = {
  document: (r) => r.id === "doc.arith.lines" || r.id === "doc.arith.total",
  production: (r) => r.id === "energy.production",
  fit: (r) => r.id === "energy.sizing",
  financial: (r) => r.id === "fin.payback",
  completeness: (r) => r.id === "evidence.scope",
  equipment: (r) => r.id === "evidence.documentation",
  technical: (r) => r.id.startsWith("tech.string"),
};

const SEV_RANK = { critical: 0, major: 1, minor: 2, info: 3 };
/** The findings, the most severe first (critical, major, minor, then the rest), each kind in its own order. */
export function bySeverity(records) {
  return (records || []).map((r, i) => ({ r, i, s: SEV_RANK[severityOf(r)] ?? 3 })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.r);
}

const concluded = (r) => r.status !== "incomplete";

/**
 * The label of one area from its findings (rows 1 to 6 above).
 * @returns {{ label: string, rule: string, decidedBy: string|null }}  decidedBy: the finding that set the label, when one did
 */
export function labelFor(area, records, { conflicts = 0 } = {}) {
  const recs = records || [];
  const done = recs.filter(concluded);
  if (!done.length) return { label: "insufficient", rule: "nothing_concluded", decidedBy: recs.length ? bySeverity(recs)[0].id : null };
  const worst = (pred) => bySeverity(done.filter(pred))[0] || null;
  let w = worst((r) => r.outcome === "problem");
  if (w) return { label: "inconsistent", rule: "any_problem", decidedBy: w.id };
  w = worst((r) => r.outcome === "attention");
  if (w) return { label: "clarify", rule: "any_attention", decidedBy: w.id };
  if (area === "document" && conflicts > 0) return { label: "clarify", rule: "conflicting_values", decidedBy: null };
  const main = MAIN[area];
  if (main && !done.some(main)) {
    const m = recs.find(main);
    return { label: "insufficient", rule: "main_unchecked", decidedBy: m ? m.id : null };
  }
  const open = recs.find((r) => !concluded(r));
  if (open) return { label: "consistent", rule: "some_unchecked", decidedBy: open.id };
  const low = done.find((r) => confidenceOf(r) === "low");
  if (low) return { label: "consistent", rule: "low_confidence", decidedBy: low.id };
  return { label: "verified", rule: "all_fine", decidedBy: null };
}

/**
 * Every area with its label and findings (most severe first), the worst label, and the findings to read first (critical and major).
 * @param {object} a  an assessment (lib/assessOffer.js)
 */
export function verdictsOf(a) {
  const records = (a && a.records) || [];
  const conflicts = a && a.fields && Array.isArray(a.fields.conflicting) ? a.fields.conflicting.length : 0;
  const areas = AREAS.map((id) => {
    const recs = bySeverity(records.filter((r) => areaOf(r) === id));
    return { id, records: recs, ...labelFor(id, recs, { conflicts }) };
  });
  const worst = areas.reduce((w, x) => (LABEL_WORSE[x.label] > LABEL_WORSE[w] ? x.label : w), "verified");
  const first = bySeverity(records.filter((r) => ["critical", "major"].includes(severityOf(r))));
  return { version: VERDICTS_VERSION, areas, byArea: Object.fromEntries(areas.map((x) => [x.id, x])), worst, first };
}

// ---------------------------------------------------------------- the completeness table

/**
 * Item states. Something the documents do not show is said in one of three ways, never guessed between:
 *   not_in_quote       the quote does not show it, and no other document was added (it may be in a contract nobody has seen)
 *   not_shown          several documents were added, and none of them shows it
 *   confirmed_missing  a document says it is not included
 *   not_asked          the offer was typed in by hand and nothing was asked about the item: not missing, a question (2026-12-22)
 * and beside them: in_offer (the quote states it), other_doc (another document you added states it), conflicting (two documents disagree).
 */
export const COMPLETENESS_STATES = ["in_offer", "other_doc", "not_in_quote", "not_shown", "confirmed_missing", "conflicting", "not_asked"];
export const MISSING_STATES = ["not_in_quote", "not_shown", "confirmed_missing"];
const SCOPE_ASK = { dc_protection: "q_protections", ac_protection: "q_protections", earthing: "q_earthing", grid_application: "q_grid_application", commissioning: "q_commissioning", documents: "q_documents", monitoring: "q_monitoring", meter: "q_meter", permits: "q_permits", maintenance: "q_maintenance", mounting: "q_mounting", cabling: "q_cabling" };
const WARRANTIES = [["panel product warranty", "panel"], ["panel performance warranty", "panel"], ["inverter warranty", "inverter"], ["battery warranty", "battery"], ["workmanship warranty", null]];

/**
 * The completeness table, from the findings alone (so a saved check shows it too): one row per item a complete offer states.
 * @returns {{ rows: { item: string, kind: "scope"|"warranty"|"term", state: string, page: number|null, years?: number|null, steps?: number|null, ask: string|null }[], documents: number }}
 *   item: a scope item (sc_ wording), a warranty's input name, or "payment", "validity", "installer"
 */
export function completenessOf(a) {
  const recs = (a && a.records) || [];
  const rec = (id) => recs.find((r) => r.id === id) || null;
  const scope = rec("evidence.scope"), terms = rec("evidence.terms");
  const sr = (scope && scope.result) || {};
  const docs = Array.isArray(sr.documents) ? sr.documents : [];
  const quote = (docs.find((d) => d.role === "offer") || docs[0] || {}).id || null;
  const missingState = sr.unasked ? "not_asked" : docs.length > 1 ? "not_shown" : "not_in_quote";
  const rows = [];
  if (scope) {
    const byName = new Map((scope.inputs || []).map((i) => [i.name, i]));
    for (const k of SCOPE_ITEMS) {
      const inp = byName.get(`scope: ${k}`) || {};
      const st = inp.value || "not_stated";
      const doc = sr.docOf && sr.docOf[k];
      const state = (sr.conflicting || []).includes(k) ? "conflicting" : st === "excluded" ? "confirmed_missing" : st === "included" ? (doc && quote && doc !== quote ? "other_doc" : "in_offer") : missingState;
      rows.push({ item: k, kind: "scope", state, page: inp.page ?? null, ask: state === "in_offer" || state === "other_doc" ? null : SCOPE_ASK[k] || null });
    }
  }
  if (terms) {
    const parts = new Set(recs.filter((r) => r.id === "evidence.equipment").flatMap((r) => ((r.result && r.result.lines) || []).map((l) => l.category)));
    const battery = !!(a && a.system && a.system.battery);
    const byName = new Map((terms.inputs || []).map((i) => [i.name, i]));
    const tr = terms.result || {};
    for (const [name, part] of WARRANTIES) {
      if (part === "battery" && !battery) continue;
      if (part && part !== "battery" && parts.size && !parts.has(part)) continue;
      const y = tr.warranties && tr.warranties[name] != null ? tr.warranties[name] : null;
      const inp = byName.get(name) || {};
      rows.push({ item: name, kind: "warranty", state: y != null ? "in_offer" : missingState, page: inp.page ?? null, years: y, ask: y != null ? null : "q_warranty" });
    }
    const steps = Number.isFinite(tr.paymentSteps) ? tr.paymentSteps : 0;
    rows.push({ item: "payment", kind: "term", state: steps ? "in_offer" : missingState, page: null, steps: steps || null, ask: steps ? (tr.paymentOff ? "q_payment" : null) : "q_payment" });
    const validity = rec("terms.validity");
    rows.push({ item: "validity", kind: "term", state: validity ? "in_offer" : missingState, page: null, days: validity && validity.result ? validity.result.days : null, ask: validity ? null : "q_validity" });
  }
  const inst = rec("evidence.installer");
  // named or not, the installer is looked up in the public register by the person (VoltMira does not query it)
  if (inst) { const name = (inst.result && inst.result.name) || null; rows.push({ item: "installer", kind: "term", state: name ? "in_offer" : missingState, page: null, name, ask: "q_installer_register" }); }
  return { rows, documents: docs.length };
}

/** The items a complete offer states that this one does not show (any of the three "missing" states), in table order. */
export const missingItems = (a) => completenessOf(a).rows.filter((r) => MISSING_STATES.includes(r.state) || r.state === "conflicting");
