// lib/fieldState.js: one plain state for every value a check uses, built from what the value already carries (lib/offerModel.js Field: its
// source kind, whether its words were found on the page, whether the person confirmed it; engine/evidence.js: an input's grade). Not a second
// model: the same facts, named the way the person and the report talk about them.
//
//   official             confirmed by official documentation: a manufacturer's datasheet (arrives with the equipment register, Phase 3)
//   extracted            read from the offer, its words found on the page, and confirmed by the person
//   needs_confirmation   read from the offer, but not confirmed yet, or its words or its number were not found on the page, or read from an image
//   unreadable           the page it would be on could not be read
//   provided_by_you      typed by the person, or a reading they corrected (the original reading is kept beside it, `_orig`)
//   external             public data with its source and date: PVGIS, NASA POWER, the tariff register
//   calculated           computed by VoltMira from other values
//   estimated            a named VoltMira assumption
//   not_provided         nothing given
//   conflicting          two documents of the check give different values, and the person has not chosen yet (lib/docMerge.js). Once they
//                        pick a reading or type their own, the field takes the state of what they chose; the readings stay in `conflict`.
//
// A value read from a datasheet the person added is `extracted` or `needs_confirmation` like any other reading: `official` is kept for the
// equipment register's official datasheets (Phase 3).
//
// Pure; runs in Node and in the browser.
import { SCOPE_ITEMS } from "./offerModel.js";

export const FIELD_STATES = ["official", "extracted", "needs_confirmation", "unreadable", "provided_by_you", "external", "calculated", "estimated", "not_provided", "conflicting"];

/** The state of one Field of an offer: { value, source: { kind, check }, confirmed, _orig?, conflict? }. */
export function fieldState(f) {
  if (!f || typeof f !== "object") return "not_provided";
  if (Array.isArray(f.conflict) && f.conflict.length > 1 && (f.value == null || f.value === "")) return "conflicting";
  const s = f.source || {};
  if (f.value == null || f.value === "") return s.check === "unreadable" ? "unreadable" : "not_provided";
  if (s.kind === "datasheet") return "official";
  if (s.kind === "user") return "provided_by_you";
  if (s.kind === "proposal") return f.confirmed === true && s.check === "verified" ? "extracted" : "needs_confirmation";
  if (s.kind === "scan") return "needs_confirmation";
  return "provided_by_you";
}

/** True when the person changed a value that had been read from a document (the reading is kept in `_orig`). */
export const isCorrected = (f) => !!(f && f._orig && typeof f._orig === "object");

/** The state of an input of a finding (engine/evidence.js), from its grade. */
export function inputState(i) {
  if (!i || typeof i !== "object") return "not_provided";
  if (i.value == null) return "not_provided";
  return { datasheet: "official", proposal: "extracted", public_data: "external", user_entered: "provided_by_you", assumption: "estimated", derived: "calculated" }[i.grade] || "estimated";
}

/** Every Field of an offer with its path: the numbers the checks use, the text fields, and the scope items. */
export function offerFields(offer) {
  const o = offer || {};
  const out = [];
  const add = (path, f) => { if (f && typeof f === "object" && "value" in f) out.push([path, f]); };
  add("currency", o.currency); add("seller", o.seller); add("vatIncluded", o.vatIncluded); add("vatRatePct", o.vatRatePct); add("siteLocality", o.siteLocality);
  for (const g of ["stated", "claims", "terms", "layout"]) for (const [k, f] of Object.entries(o[g] || {})) add(`${g}.${k}`, f);
  for (const l of o.lines || []) for (const k of ["quantity", "unitRating", "unitPrice", "lineTotal", "warrantyYears"]) add(`lines.${l.id}.${k}`, l[k]);
  for (const k of SCOPE_ITEMS) {
    const e = o.scope && o.scope[k];
    if (e) out.push([`scope.${k}`, { value: e.status === "not_stated" ? null : e.status, source: e.source || {}, confirmed: true, ...(e._orig ? { _orig: e._orig } : {}), ...(e.conflict ? { conflict: e.conflict } : {}) }]);
  }
  (o.datasheets || []).forEach((s, i) => { for (const [k, f] of Object.entries(s.values || {})) add(`datasheets.${i}.${s.kind}.${k}`, f); });
  return out;
}

/**
 * The states of an offer's fields, counted, and the paths of the ones that matter for what to ask next: those that need the person's
 * confirmation, the ones they corrected, and the conflicting ones. Small enough to travel with the assessment.
 */
export function fieldSummary(offer) {
  const counts = Object.fromEntries(FIELD_STATES.map((s) => [s, 0]));
  const needsConfirmation = [], corrected = [], conflicting = [];
  for (const [path, f] of offerFields(offer)) {
    const st = fieldState(f);
    counts[st]++;
    if (st === "needs_confirmation") needsConfirmation.push(path);
    if (st === "conflicting") conflicting.push(path);
    if (isCorrected(f)) corrected.push(path);
  }
  return { counts, needsConfirmation: needsConfirmation.slice(0, 40), corrected: corrected.slice(0, 40), conflicting: conflicting.slice(0, 40) };
}
