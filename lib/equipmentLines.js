// lib/equipmentLines.js: the panels, inverters and batteries of an offer, looked up in VoltMira's equipment register.
//
// A line is IN the register only in two ways, and the check says which:
//   exact      the line's own text (maker, model, description) contains the model's exact identifier (engine/equipment matchEquipment)
//   confirmed  the register offered one to three close models and the person tapped one ("Is this the panel in your offer?"); the
//              choice travels with the offer as line.registerPick and is honoured only while it is still one of that line's candidates
// Anything else is NOT in the register: the line keeps its own name and rating, and a check that needs its datasheet values says it
// could not be run. A person who answers "none of these" (registerPick "none") is never asked again for that line.
//
// The values of an exact match are the maker's (evidence grade "datasheet"); those of a confirmed one rest on the person's answer for
// WHICH model it is, so the checks grade them as the person's ("user_entered"): they can raise a question, never a red finding
// (docs/engineering/methods.md 1.5).
//
// Pure; runs in the browser (step 3 of /verify) and on the server (the assessment and its run manifest).
import { matchEquipment, byId, KIND_OF, EQUIPMENT_VERSION } from "@voltmira/engine/equipment";

export const NONE_PICK = "none";

/** The rating a line states, in the register's unit for its kind (W per module, kW per inverter, kWh per battery), or null. */
export function lineRating(line, kind) {
  const v = Number(line && line.unitRating && line.unitRating.value);
  if (!(v > 0)) return null;
  const u = (line && line.ratingUnit) || "none";
  if (kind === "module") return u === "W" || u === "Wp" ? v : u === "kW" || u === "kWp" ? v * 1000 : null;
  if (kind === "inverter") return u === "kW" || u === "kWp" ? v : u === "W" || u === "Wp" ? v / 1000 : null;
  if (kind === "battery") return u === "kWh" ? v : null;
  return null;
}

/**
 * One line against the register.
 * @returns {null | { lineId, kind, status, entry, how: "exact"|"confirmed"|null, declined: boolean, candidates: object[], family, why }}
 *   null for a line that is not a panel, an inverter or a battery
 */
export function resolveLine(line) {
  const kind = line && KIND_OF[line.category];
  if (!kind) return null;
  // an exact identifier is matched whatever rating the line states; the rating only narrows close names
  const m = matchEquipment({ kind, maker: line.maker, model: line.model, text: line.description, rating: lineRating(line, kind) });
  const rating = lineRating(line, kind);
  const base = { lineId: line.id || "", kind, status: m.status, candidates: m.candidates, family: m.family, why: m.why };
  // an exact model beside a rating it does not have ("JKM435N-54HL4R", 550 W): the model counts, and the difference is pointed out
  const off = (e) => (rating != null && e && Math.abs(e.rating - rating) > (kind === "module" ? 0.5 : 0.05) ? { line: rating, register: e.rating } : null);
  if (m.status === "exact") return { ...base, entry: m.entry, how: "exact", declined: false, ratingMismatch: off(m.entry) };
  const pick = typeof line.registerPick === "string" ? line.registerPick : "";
  if (pick === NONE_PICK && m.status === "candidates") return { ...base, entry: null, how: null, declined: true };
  const chosen = m.status === "candidates" ? m.candidates.find((e) => e.id === pick) : null;
  if (chosen) return { ...base, entry: chosen, how: "confirmed", declined: false, ratingMismatch: off(chosen) };
  return { ...base, entry: null, how: null, declined: false };
}

/** Every equipment line of an offer against the register, in the offer's order. */
export function offerEquipment(offer) {
  return ((offer && offer.lines) || []).map(resolveLine).filter(Boolean);
}

/** The register entries a check used, for its run manifest: which line, which model, and how it was matched. */
export function equipmentManifest(offer) {
  const used = offerEquipment(offer).filter((r) => r.entry).map((r) => ({ line: r.lineId, id: r.entry.id, how: r.how }));
  return { version: EQUIPMENT_VERSION, used };
}

/** A pick as the offer may carry it: a register id or "none", nothing else. */
export function cleanPick(v) {
  if (v === NONE_PICK) return NONE_PICK;
  return typeof v === "string" && byId(v) ? v : null;
}
