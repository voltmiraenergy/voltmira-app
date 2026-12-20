// lib/offerHeadline.js — the one sentence at the top of an offer's result sheet. Never a score: it says whether the offer's own numbers hold
// together, how many things to clear up before signing, and whether anything is demonstrably wrong. Codes and counts only; the page words it.
//
//   hl_problem    something is demonstrably wrong (a red finding)          {n} problems, {q} questions
//   hl_thin       the offer says too little to check its own numbers         {q} questions
//   hl_clarify    the numbers hold together, {q} things to clear up         {q}
//   hl_clarify_doc_unknown  the numbers could not all be checked, {q} things to clear up
//   hl_clarify_doc_off      some of the documents' numbers do not agree, {q} things to clear up
//   hl_clarify_read         the numbers hold together, and some findings need a closer look (they raised no question to send)
//   hl_all_clear  nothing to clear up among what could be checked
// The headline is never better than the worst label of the seven areas (lib/offerVerdicts.js): "the numbers hold together" only when the
// document-quality area is fine, "nothing to clear up" only when no area asks for clarification or shows an inconsistency.
import { severityOf } from "@voltmira/engine/evidence";
import { verdictsOf } from "./offerVerdicts.js";

const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);

/** How many questions the sheet puts first: enough to matter, few enough to send. The rest stay one click away. */
export const PRIMARY_QUESTIONS = 7;

/** At most this many of the first questions may come from the scope checklist (protections, earthing, papers...), so the list stays varied. */
export const PRIMARY_SCOPE_MAX = 2;
const OUTCOME_RANK = { problem: 0, attention: 1, ok: 2, incomplete: 3 };
const SEV_RANK = { critical: 0, major: 1, minor: 2, info: 3 };
// what matters most to a buyer first: whether the offer adds up, then the energy, the money, the power cut, the terms and the equipment,
// then the scope checklist; the price (never judged) and the datasheet values last
const DIM_RANK = { document: 0, energy: 1, financial: 2, register: 2, outage: 3, evidence: 4, price: 6, technical: 7 };
const SCOPE_ID = "evidence.scope";

/**
 * The questions to send first and the others. A question raised by a more severe finding goes first (critical, then major: engine/evidence.js
 * severityOf), then by a worse finding; among equals, the more important part of the offer goes first (DIM_RANK), and only a couple may come
 * from the scope checklist. The rest (including those every offer should answer)
 * follow in the assessment's own order.
 */
export function splitQuestions(a) {
  const all = (a && a.questions) || [];
  const byId = new Map(((a && a.records) || []).map((r) => [r.id, r]));
  const score = (q) => {
    const recs = (q.from || []).map((id) => byId.get(id)).filter(Boolean);
    if (!recs.length) return null;
    const state = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
    const sev = Math.min(...recs.map((r) => SEV_RANK[severityOf(r)] ?? 3));
    const o = Math.min(...recs.map((r) => OUTCOME_RANK[state(r)] ?? 3));
    const d = Math.min(...recs.map((r) => (r.id === SCOPE_ID ? 5 : DIM_RANK[r.dimension] ?? 8)));
    return { sev, o, d, scopeOnly: recs.every((r) => r.id === SCOPE_ID) };
  };
  const ranked = all.map((q, i) => ({ q, i, s: score(q) })).filter((x) => x.s).sort((x, y) => x.s.sev - y.s.sev || x.s.o - y.s.o || x.s.d - y.s.d || x.i - y.i);
  const primary = [];
  let scope = 0;
  for (const x of ranked) {
    if (primary.length >= PRIMARY_QUESTIONS) break;
    if (x.s.scopeOnly) { if (scope >= PRIMARY_SCOPE_MAX) continue; scope++; }
    primary.push(x.q);
  }
  const first = new Set(primary);
  return { primary, secondary: all.filter((q) => !first.has(q)) };
}

/**
 * @param {object} a  an assessment (lib/assessOffer.js)
 * @returns {{ code: string, problems: number, questions: number, attention: number, documentState: string, worst: string }}
 */
export function headlineOf(a) {
  const recs = (a && a.records) || [];
  const count = (s) => recs.filter((r) => stateOf(r) === s).length;
  const problems = count("problem"), attention = count("attention");
  // the questions raised by what was found (the standing ones every offer gets are not counted)
  const questions = splitQuestions(a).primary.length;
  const doc = recs.filter((r) => r.dimension === "document");
  const docReal = doc.filter((r) => r.status !== "incomplete");
  const documentState = !doc.length ? "none" : !docReal.length ? "incomplete" : docReal.some((r) => r.outcome === "problem") ? "problem" : docReal.some((r) => r.outcome === "attention") ? "attention" : "ok";
  const v = verdictsOf(a);
  const docLabel = v.byArea.document.label;
  let code;
  if (problems) code = "hl_problem";
  else if (docLabel === "clarify") code = "hl_clarify_doc_off";
  else if (docLabel === "insufficient") code = docReal.length || recs.some((r) => r.dimension === "energy" && r.status !== "incomplete") ? "hl_clarify_doc_unknown" : "hl_thin";
  else if (attention || questions) code = questions ? "hl_clarify" : "hl_clarify_read";
  else code = "hl_all_clear";
  return { code, problems, questions, attention, documentState, worst: v.worst };
}
