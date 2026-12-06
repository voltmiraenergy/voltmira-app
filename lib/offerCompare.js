// lib/offerCompare.js — up to three checked offers side by side, on the same rows. Each column is one offer as the check saw it (its
// assessment, and the offer that was confirmed); every number comes from the offer itself or from the engine's own records, nothing is ranked
// and no offer is called the best. The rows are codes and numbers; the page words them. The offers are comparable only when they were checked
// for the same home: `sameHome` says whether the answers about the home (address, yearly use, kind of property) agree.
import { headlineOf, splitQuestions } from "./offerHeadline.js";

export const MAX_COMPARE = 3;
const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const fv = (f) => (f && typeof f === "object" ? num(f.value) : num(f));

/** One column: what the offer says and what the check found, as numbers and states. */
export function compareColumn(entry) {
  const a = entry.assessment, o = entry.offer || {};
  const rec = (id) => a.records.find((r) => r.id === id) || null;
  const sys = a.system || {};
  const h = headlineOf(a);
  const prod = rec("energy.production"), pay = rec("fin.payback"), val = rec("fin.value"), price = rec("price.reference"), out = rec("outage.behaviour"), scope = rec("evidence.scope");
  const real = (r) => r && r.status !== "incomplete";
  const terms = o.terms || {};
  return {
    label: entry.label || null,
    // the same count the sheet's headline gives (the questions to send first), and all the questions the findings raised
    headline: h.code, problems: h.problems, questions: h.questions, questionsAll: (a.questions || []).filter((q) => (q.from || []).length).length,
    price: num(sys.price), currency: a.currency || null,
    perKwp: price && price.result ? num(price.result.perKwp) : null,
    dcKwp: num(sys.dcKwp), acKw: num(sys.acKw), batteryKwh: sys.battery ? num(sys.battery.usableKwh ?? sys.battery.nominalKwh) : null,
    claimedKwh: fv(o.claims && o.claims.annualKwh),
    expectedKwh: real(prod) && prod.result.range ? prod.result.range.map(num) : null,
    claimedPayback: fv(o.claims && o.claims.paybackYears),
    paybackRange: real(pay) && pay.result.years ? [num(pay.result.years.best), num(pay.result.years.worst)] : null,
    valueRange: real(val) && val.result.scenarios ? [num(val.result.scenarios.worst && val.result.scenarios.worst.total), num(val.result.scenarios.best && val.result.scenarios.best.total)] : null,
    outage: out ? { code: out.code, state: stateOf(out) } : null,
    warrantyPanel: fv(terms.warrantyPanelProductYears), warrantyInverter: fv(terms.warrantyInverterYears), workmanship: fv(terms.workmanshipYears),
    scopeGaps: scope && scope.result && Array.isArray(scope.result.essentialGaps) ? scope.result.essentialGaps.length : null,
    states: Object.fromEntries(["document", "energy", "financial", "outage", "evidence"].map((d) => [d, (a.dimensions && a.dimensions[d] && a.dimensions[d].state) || "none"])),
  };
}

/**
 * @param {{ assessment: object, offer?: object, label?: string, home?: { address?: string, kwhYear?: number, kind?: string } }[]} entries
 * @returns {{ columns: object[], sameHome: boolean, currencies: string[] }}
 */
export function compareOffers(entries) {
  const list = (entries || []).filter((e) => e && e.assessment && Array.isArray(e.assessment.records)).slice(0, MAX_COMPARE);
  const columns = list.map(compareColumn);
  const key = (e) => {
    const h = e.home || {};
    return [String(h.address || "").trim().toLowerCase().replace(/\s+/g, " "), num(e.assessment.use && e.assessment.use.kwhYear), e.assessment.kind || "residential"].join("|");
  };
  const sameHome = list.length < 2 || list.every((e) => key(e) === key(list[0]));
  const currencies = [...new Set(columns.map((c) => c.currency).filter(Boolean))];
  return { columns, sameHome, currencies };
}
