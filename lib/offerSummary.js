// lib/offerSummary.js: the four blocks at the top of a result and of page 1 of the report (Verify A4, the brief's section 10): what VoltMira
// found, what needs attention, what is still unknown, and what to do next.
//
// Presentation only. It sorts what the assessment already holds (the findings and their severity, the completeness table, the values two
// documents disagree on, the questions) and decides nothing: no finding changes, no label, no count the page does not already show. It
// returns record ids, counts and step codes; the page (app/_verify/results.js) and the report (lib/offerReport.js) word them the same way.
//
//   found      the findings that hold, the check each area cannot be judged without first, then in the order of the areas
//   attention  the problems and the points to clear up, the most severe first; at the same severity a problem before a point to clear up
//   unknown    the checks that could not be made (the main ones first), the items no document shows, the values the documents disagree on,
//              and (on the page only) the answers about the home the person skipped
//   next       what to do, in order: a problem first, then choosing between documents, the skipped answers, the questions, checking again
import { AREAS, areaOf, bySeverity, completenessOf } from "./offerVerdicts.js";
import { splitQuestions } from "./offerHeadline.js";

/** How many sentences each block shows; the rest are one link away, in their area. */
export const SUMMARY_SHOW = 3;

const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
const MAIN = new Set(["doc.arith.lines", "doc.arith.total", "energy.production", "energy.sizing", "fin.payback", "evidence.scope", "evidence.documentation"]);
const isMain = (r) => MAIN.has(r.id) || r.id.startsWith("tech.string");
/** The main checks first, then the order of the areas, then the assessment's own order. */
const byArea = (recs) => recs.map((r, i) => ({ r, i })).sort((x, y) => Number(isMain(y.r)) - Number(isMain(x.r)) || AREAS.indexOf(areaOf(x.r)) - AREAS.indexOf(areaOf(y.r)) || x.i - y.i).map((x) => x.r);

/**
 * @param {object} a  an assessment (lib/assessOffer.js)
 * @param {{ skipped?: number }} [o]  how many answers about the home the person skipped (known only to the page)
 * @returns {{
 *   found: { ids: string[], total: number },
 *   attention: { ids: string[], total: number, problems: number },
 *   unknown: { ids: string[], total: number, notShown: number, conflicts: number, skipped: number },
 *   next: Array<{ code: "problem"|"choose"|"answer"|"send"|"recheck"|"read_limits", n?: number }>
 * }}
 */
export function summaryOf(a, { skipped = 0 } = {}) {
  const recs = (a && a.records) || [];
  const of = (s) => recs.filter((r) => stateOf(r) === s);
  const found = byArea(of("ok"));
  const attention = bySeverity([...of("problem"), ...of("attention")]);
  const problems = of("problem").length;
  const open = byArea(of("incomplete"));
  const notShown = completenessOf(a).rows.filter((r) => r.state === "not_in_quote" || r.state === "not_shown").length;
  const conflicts = a && a.fields && Array.isArray(a.fields.conflicting) ? a.fields.conflicting.length : 0;
  const questions = splitQuestions(a).primary.length;

  const next = [];
  if (problems) next.push({ code: "problem", n: problems });
  if (conflicts) next.push({ code: "choose", n: conflicts });
  if (skipped) next.push({ code: "answer", n: skipped });
  if (questions) next.push({ code: "send", n: questions });
  if (questions || attention.length) next.push({ code: "recheck" });
  // always last: before signing, know what the check did not cover (with nothing to clear up, it is the only step)
  next.push({ code: "read_limits" });

  const ids = (list) => list.slice(0, SUMMARY_SHOW).map((r) => r.id);
  return {
    found: { ids: ids(found), total: found.length },
    attention: { ids: ids(attention), total: attention.length, problems },
    unknown: { ids: ids(open), total: open.length, notShown, conflicts, skipped },
    next,
  };
}

/** Where "Report a mistake" writes to: the contact mailbox of the legal pages and security.txt. */
export const MISTAKE_TO = "voltmiraenergy@gmail.com";

/**
 * The "Report a mistake" link: an e-mail the person writes from their own mail program. It carries the input fingerprint
 * (lib/runManifest.js) and, in a report, the report code, so the check can be found and run again; nothing from the documents, the address
 * or the answers. Nothing is sent or stored by VoltMira: it is an ordinary e-mail, if the person sends it.
 * @param {object} a  an assessment
 * @param {{ t: Function, code?: string|null }} o
 */
export function mistakeHref(a, { t, code = null }) {
  const fp = (a && a.manifest && typeof a.manifest.inputHash === "string" && a.manifest.inputHash) || null;
  const body = [t("mk_body"), "", ...(code ? [t("mk_code", { code })] : []), ...(fp ? [t("mk_fp", { fp })] : []), "", t("mk_what"), ""].join("\n");
  return `mailto:${MISTAKE_TO}?subject=${encodeURIComponent(t("mk_subject"))}&body=${encodeURIComponent(body)}`;
}
