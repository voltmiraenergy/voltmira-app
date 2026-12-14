// lib/docMerge.js: the readings of several documents of one check, made into one offer. Never by picking silently:
//
//   - The FIRST offer document is the main one. Another offer document (an annex, the same offer as a spreadsheet) fills what the main one does
//     not say; where both say something about the same thing and it differs, the value is left EMPTY and both readings are kept in `conflict`,
//     each with its document, page and quote, for the person to choose (lib/offerModel.js). A value nobody chose is not used by any check.
//   - The equipment lines come from the main offer document (the same lines printed twice are one list, not two); from another one only when
//     the main one has none. The same holds for the payment plan.
//   - Datasheet readings are kept per product. Two readings of the same model that differ are a conflict like any other.
//   - Each datasheet is compared with the offer: is it for the equipment the offer names, and does it give the same power or capacity? What
//     differs is said (a flag the person sees), never corrected: which one is right is a question for the installer.
// Pure; runs in the browser and in Node.
import { normalizeOffer, SCOPE_ITEMS, toKw } from "./offerModel.js";

const clone = (o) => JSON.parse(JSON.stringify(o));
const NO_SRC = () => ({ kind: null, page: null, label: "", quote: "", check: null });

/** Company names compare without their legal form, case, accents or punctuation. */
const LEGAL = /(^|\s)(s\.?r\.?l\.?|s\.?a\.?|i\.?i\.?|î\.?i\.?|o\.?o\.?o\.?|ооо|оао|зао|ип|ltd|llc|gmbh)(?=\s|$)/giu;
const normText = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(LEGAL, " ").replace(/[^\p{L}\p{N}]+/gu, "");
/** Two readings say the same thing: numbers within a tenth of a percent (or a cent), text alike once normalised. */
export function same(a, b) {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= Math.max(0.001 * Math.max(Math.abs(a), Math.abs(b)), 0.011);
  if (typeof a === "string" && typeof b === "string") return normText(a) === normText(b);
  return a === b;
}

/** A Field after a second reading: unchanged when it agrees or says nothing, taken when the first said nothing, else a conflict. */
export function mergeField(a, b) {
  if (!b || b.value == null) return a;
  if (!a || (a.value == null && !a.conflict)) return clone(b);
  const alts = a.conflict ? clone(a.conflict) : [{ value: a.value, source: clone(a.source) }];
  if (alts.some((x) => same(x.value, b.value))) return a;
  if (alts.length >= 4) return { ...a, value: null, source: NO_SRC(), confirmed: false, conflict: alts };
  alts.push({ value: b.value, source: clone(b.source) });
  return { value: null, source: NO_SRC(), confirmed: false, conflict: alts };
}

function mergeScope(a, b) {
  if (!b || b.status === "not_stated") return a;
  if (a.status === "not_stated" && !a.conflict) return clone(b);
  const alts = a.conflict ? clone(a.conflict) : [{ status: a.status, source: clone(a.source) }];
  if (alts.some((x) => x.status === b.status)) return a;
  alts.push({ status: b.status, source: clone(b.source) });
  return { status: "not_stated", source: NO_SRC(), conflict: alts };
}

const GROUPS = ["stated", "claims", "terms", "layout"];
const SINGLE = ["currency", "seller", "siteLocality", "vatIncluded", "vatRatePct"];

/** Model names compare without spaces, dashes, slashes or case: "JAM72S30-550/MR" is "JAM72S30 550 MR". */
export const modelKey = (s) => String(s || "").toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
const CATEGORY = { module: "panel", inverter: "inverter", battery: "battery" };

/** The rating of an offer line in the unit the datasheet uses for that kind (W for a panel, kW for an inverter, kWh for a battery), or null. */
function lineRating(l, kind) {
  const v = l.unitRating && l.unitRating.value;
  if (v == null) return null;
  if (kind === "module") { const kw = toKw(v, l.ratingUnit); return kw == null ? null : Math.round(kw * 1000 * 100) / 100; }
  if (kind === "inverter") return toKw(v, l.ratingUnit);
  return l.ratingUnit === "kWh" ? v : null;
}
const SHEET_RATING = { module: ["pmaxW"], inverter: ["acKw"], battery: ["nominalKwh", "usableKwh"] };

/** What a datasheet says against what the offer says: is it for the equipment offered, and with the same power or capacity? */
export function crossCheck(offer, sheet) {
  const flags = [];
  const lines = (offer.lines || []).filter((l) => l.category === CATEGORY[sheet.kind] && !l.owned);
  if (!lines.length) return [{ code: "sheet_not_in_offer", doc: sheet.doc, kind: sheet.kind }];
  // the model the values were read for (one column of the sheet), and every model the sheet covers
  const read = modelKey(sheet.model);
  const listed = (sheet.models || []).map(modelKey).filter((k) => k.length >= 3);
  const lineKey = (l) => modelKey(l.model);
  const isRead = (l) => (read.length >= 3 && lineKey(l) === read) || (read.length >= 5 && modelKey(l.description + " " + l.maker + " " + l.model).includes(read));
  const exact = lines.filter(isRead);
  const sibling = exact.length ? [] : lines.filter((l) => lineKey(l).length >= 3 && listed.includes(lineKey(l)));
  const named = lines.filter((l) => lineKey(l).length >= 3);
  let compareOn = [];
  if (exact.length) compareOn = exact;
  // the sheet covers the model offered, but its values were read for another of its models: they are not that panel's values
  else if (sibling.length) flags.push({ code: "sheet_other_column", doc: sheet.doc, kind: sheet.kind, model: sheet.model || "", offerModel: sibling[0].model });
  else if (named.length) flags.push({ code: "sheet_other_model", doc: sheet.doc, kind: sheet.kind, model: sheet.model || "", offerModel: named[0].model });
  else {
    flags.push({ code: "model_not_in_offer", doc: sheet.doc, kind: sheet.kind, model: sheet.model || "" });
    // the offer names no model: with one line of that kind, a different power is itself a sign the sheet is for something else
    if (lines.length === 1) compareOn = lines;
  }
  const sv = SHEET_RATING[sheet.kind].map((k) => sheet.values[k] && sheet.values[k].value).filter((v) => v != null);
  if (sv.length) {
    for (const l of compareOn) {
      const lv = lineRating(l, sheet.kind);
      if (lv == null || sv.some((v) => Math.abs(v - lv) <= 0.005 * Math.max(v, lv))) continue;
      flags.push({ code: "sheet_differs", doc: sheet.doc, kind: sheet.kind, line: l.id, offer: lv, sheet: sv[0], unit: sheet.kind === "module" ? "W" : sheet.kind === "inverter" ? "kW" : "kWh" });
    }
  }
  return flags;
}

/** Datasheet readings of the same product (same kind, same model) from different documents become one, with conflicts where they differ. */
export function mergeSheets(sheets) {
  const out = [];
  for (const s of sheets) {
    const k = modelKey(s.model);
    const twin = k ? out.find((x) => x.kind === s.kind && modelKey(x.model) === k) : null;
    if (!twin) { out.push(clone(s)); continue; }
    for (const [key, f] of Object.entries(s.values)) twin.values[key] = mergeField(twin.values[key], f);
    twin.models = [...new Set([...(twin.models || []), ...(s.models || [])])].slice(0, 12);
    if (s.units) for (const [u, v] of Object.entries(s.units)) if (twin.units && twin.units[u] === "none") twin.units[u] = v;
  }
  return out;
}

/**
 * One offer from the readings of a check's documents.
 * @param {object} a
 * @param {object[]} a.documents  the check's documents ({ id, role, name, kind, mode, sha256, pages, read })
 * @param {{ doc: string, offer: object, flags: object[] }[]} a.offers  the offer readings, in the documents' order (the first is the main one)
 * @param {{ doc: string, sheets: object[], flags: object[] }[]} [a.sheets]  the datasheet readings
 * @returns {{ offer: object, flags: object[] } | null}  null when no offer document could be read
 */
export function mergeReadings({ documents = [], offers = [], sheets = [] }) {
  if (!offers.length) return null;
  const tag = (doc) => (f) => ({ ...f, doc });
  const flags = (offers[0].flags || []).map(tag(offers[0].doc));
  const base = clone(offers[0].offer);
  for (const o of offers.slice(1)) {
    const other = o.offer;
    // what the reader said about this document's own lines matters only if its lines are the ones used
    const linesTaken = !base.lines.length && other.lines && other.lines.length > 0;
    flags.push(...(o.flags || []).filter((f) => !f.line || linesTaken).map(tag(o.doc)));
    for (const k of SINGLE) {
      const m = mergeField(base[k], other[k]);
      if (m) base[k] = m;
    }
    for (const g of GROUPS) {
      if (!other[g]) continue;
      base[g] = base[g] || {};
      for (const [k, f] of Object.entries(other[g])) if (k !== "payment") base[g][k] = mergeField(base[g][k], f);
    }
    for (const k of SCOPE_ITEMS) base.scope[k] = mergeScope(base.scope[k], other.scope && other.scope[k]);
    if (!base.lines.length && other.lines && other.lines.length) base.lines = clone(other.lines);
    if (!base.terms.payment.length && other.terms && other.terms.payment && other.terms.payment.length) base.terms.payment = clone(other.terms.payment);
    if (base.topology === "unknown" && other.topology && other.topology !== "unknown") base.topology = other.topology;
    else if (other.topology && other.topology !== "unknown" && other.topology !== base.topology) flags.push({ code: "topology_differs", doc: o.doc });
    if (!base.mounting && other.mounting) base.mounting = other.mounting;
    else if (other.mounting && base.mounting && other.mounting !== base.mounting) flags.push({ code: "mounting_differs", doc: o.doc });
    if (other.notes) base.notes = [base.notes, other.notes].filter(Boolean).join(" ").slice(0, 400);
  }
  for (const s of sheets) flags.push(...(s.flags || []).map(tag(s.doc)));
  const merged = mergeSheets([...(base.datasheets || []), ...sheets.flatMap((s) => s.sheets || [])]);
  base.datasheets = merged;
  base.documents = documents;
  const offer = normalizeOffer(base);
  for (const s of offer.datasheets || []) flags.push(...crossCheck(offer, s));
  return { offer, flags };
}
