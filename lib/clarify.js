// lib/clarify.js — Verify Phase 7: what VoltMira understood from the documents, and which questions about the home are worth asking, one at a
// time, highest impact first. Pure; codes and numbers only (the page words them). Never a technical question: the panels', the inverter's and the
// battery's values come from the register, a datasheet or the offer (lib/assessTechnical.js), never from the person.
//
// FOR EACH ANSWER THE CHECKS NEED (FIELDS below): which areas need it (lib/offerVerdicts.js), whether a document can give it, whether a trusted
// source can, whether it can be estimated with a labelled assumption, and how much it changes the result. The plan asks what nothing else gives,
// highest impact first, at most MAX_ASKED questions unless more answers are needed for a check to run at all. What is not asked is either known
// (from a document, a saved property, an earlier answer in this tab) or estimated, and the result says which.
//
//   field        areas that need it                       a document          a trusted source                 estimate when not given
//   place        production, fit, money, technical        the offer's place   (the address is geocoded)        none: those checks wait
//   use          fit, money                               a bill (not read)   none                             none: those checks wait
//   operator     money (Moldova)                          none                none (no verified map of the     none: the money waits
//                                                                             two supply areas)
//   orientation  production                               none                none                             every possible roof, as a range
//   profile      fit, money (homes)                       none                none                             the home's usual scenarios
//   kind         fit, money                               none                none                             a home
import { systemOf } from "./assessCommon.js";

export const CLARIFY_VERSION = "2026-12-14.1";
/** The only things the person is ever asked about: their home and their use, never the equipment. */
export const HOME_FIELDS = ["place", "use", "operator", "orientation", "profile", "kind"];
/** The questions asked one at a time before the result (the others stay one click away). An ordinary home offer asks two or three. */
export const MAX_ASKED = 3;
/** Above this size an offer is probably not for a home, so the kind of property is worth asking. */
export const NOT_A_HOME_KWP = 15;

const NEEDS = {
  place: ["production", "fit", "financial", "technical"], use: ["fit", "financial"], operator: ["financial"],
  orientation: ["production"], profile: ["fit", "financial"], kind: ["fit", "financial"],
};
/** What happens when a field is not given: the checks that need it wait ("wait"), or a labelled estimate stands in. */
const WITHOUT = { place: "wait", use: "wait", operator: "wait", orientation: "range_of_roofs", profile: "home_central", kind: "home" };
const RANK = { high: 3, medium: 2, low: 1, none: 0 };

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const val = (f) => (f && typeof f === "object" ? f.value : f);

/**
 * The plan for one offer.
 * @param {{ offer: object, known?: Record<string, string|false>, answered?: string[], market?: string, kind?: string }} o
 *   known: for each field, where its answer came from ("document", "property", "demo", "earlier", "person") or false when there is none;
 *   answered: the fields the person already answered or skipped in this tab (never asked twice).
 * @returns {{ version: string, fields: object[], ask: string[], later: string[], estimated: string[], waiting: string[] }}
 *   ask: the questions to put one at a time, in order; later: the others not known, offered in the full form; estimated: fields an estimate stands
 *   in for if they stay unanswered; waiting: fields without which some checks wait
 */
export function clarifyPlan({ offer, known = {}, answered = [], market = "MD", kind = "residential" } = {}) {
  let sys = null;
  try { sys = offer ? systemOf(offer) : null; } catch { sys = null; }
  const dc = sys && sys.dc ? num(sys.dc.value) : null;
  const battery = !!(sys && sys.battery && sys.battery.present);
  const impact = {
    place: "high",
    use: "high",
    operator: market === "MD" ? "high" : "none",
    // the range of possible roofs stands in, and a claim inside it cannot be told apart: worth asking, never blocking
    orientation: "medium",
    // a home's day decides how much it uses directly; with a battery, less of it rides on that
    profile: kind === "residential" ? (battery ? "low" : "medium") : "none",
    kind: dc != null && dc > NOT_A_HOME_KWP ? "medium" : "low",
  };
  const fields = HOME_FIELDS.map((id) => ({
    id, needs: NEEDS[id], impact: impact[id], without: WITHOUT[id],
    have: known[id] || null,
    // a bill added as a document is accepted but not read yet: it cannot answer the use question
    document: id === "place" ? (offer && val(offer.siteLocality) ? "offer_place" : null) : id === "use" && offer && (offer.documents || []).some((d) => d.role === "bill") ? "bill_not_read" : null,
  }));
  const open = fields.filter((f) => !f.have && !answered.includes(f.id) && f.impact !== "none")
    .sort((a, b) => RANK[b.impact] - RANK[a.impact] || HOME_FIELDS.indexOf(a.id) - HOME_FIELDS.indexOf(b.id));
  const ask = [];
  for (const f of open) if (f.impact === "high" || (ask.length < MAX_ASKED && f.impact === "medium")) ask.push(f.id);
  const later = open.filter((f) => !ask.includes(f.id)).map((f) => f.id);
  const notGiven = fields.filter((f) => !f.have && f.impact !== "none");
  return {
    version: CLARIFY_VERSION, fields, ask, later,
    estimated: notGiven.filter((f) => f.without !== "wait").map((f) => f.id),
    waiting: notGiven.filter((f) => f.without === "wait").map((f) => f.id),
  };
}

/**
 * What VoltMira understood from the confirmed offer, for one plain sentence above the numbers: sizes, parts, price and who and where, each
 * only when the documents give it. Codes and numbers; the page words them.
 */
export function understoodOf(offer) {
  if (!offer) return null;
  let sys = null;
  try { sys = systemOf(offer); } catch { return null; }
  const lines = offer.lines || [];
  const of = (cat) => lines.filter((l) => l.category === cat && !l.owned);
  const qty = (ls) => { const q = ls.map((l) => num(val(l.quantity))); return q.length && q.every((x) => x != null) ? q.reduce((a, b) => a + b, 0) : null; };
  const same = (ls, k) => { const v = ls.map((l) => num(val(l[k]))); return v.length && v.every((x) => x != null && x === v[0]) ? v[0] : null; };
  const panels = of("panel"), inverters = of("inverter");
  return {
    dcKwp: sys.dc ? num(sys.dc.value) : null,
    panels: panels.length ? { count: qty(panels), watt: same(panels, "unitRating") } : null,
    inverters: inverters.length ? { count: qty(inverters), kw: sys.ac ? num(sys.ac.value) : null } : null,
    batteryKwh: sys.battery && sys.battery.present ? num(sys.battery.nominalKwh ?? sys.battery.usableKwh) : null,
    topology: offer.topology || "unknown",
    price: sys.price ? num(sys.price.value) : null, currency: val(offer.currency) || null, vatIncluded: val(offer.vatIncluded) ?? null,
    seller: val(offer.seller) || null, place: val(offer.siteLocality) || null,
  };
}

/**
 * For the evaluation runs only (never measured on the live site): how many questions an offer needs, and how much was filled without asking.
 * @param {{ offer: object, plan: object, corrections?: number }} o  corrections: values the person changed in the review (they keep `_orig`)
 */
export function clarifyStats({ offer, plan }) {
  const asked = plan.ask.length;
  const relevant = plan.fields.filter((f) => f.impact !== "none");
  const filled = relevant.filter((f) => f.have === "document").length;
  let corrections = 0;
  const walk = (x) => { if (!x || typeof x !== "object") return; if (Array.isArray(x)) { x.forEach(walk); return; } if ("_orig" in x) corrections++; for (const v of Object.values(x)) walk(v); };
  walk(offer);
  return { asked, fromDocuments: filled, fields: relevant.length, filledPct: relevant.length ? Math.round((filled / relevant.length) * 100) : 0, corrections };
}
