// lib/siteRecord.js — what the crew records on site for a won job (the quote's "On site" card, SiteRecord.jsx): the
// checklist, the serial numbers of what was fitted, the electrical measurements, what the technical visit found before
// the offer was signed (SurveyPart.jsx), and the client's signature at handover. Filled in on a phone,
// often with no signal: the device keeps its copy with the version it started from, and when it reaches the server
// the two are merged item by item (a teammate's changes meanwhile are kept; where both changed the same thing, the
// later one wins and the person is told). Pure, no I/O. The photos are separate (job_photos).

export const FIELD_ITEMS = ["arrive", "mount", "dc", "ac", "earthing", "test", "labels", "cleanup"];
export const SERIAL_KINDS = ["panel", "inverter", "battery", "meter"];
export const PHOTO_SLOTS = ["roof", "array", "inverter", "board", "meter", "labels"];
// the electrical measurements before switching on: the values as read, then the two checks that are only done or not
export const MEASURES = ["riso", "voc", "earth", "rcd"];
export const MEASURE_OK = ["polarity", "lom"];
// the technical visit, before the offer is signed
export const SURVEY_ROOFS = ["tile", "metal", "slate", "flat", "other"];
export const SURVEY_SHADES = ["none", "light", "mod", "heavy"];
export const SURVEY_PHOTOS = ["roof", "board", "meter"];
const SURVEY_KEYS = ["roof", "shade", "board", "notes"];
const line = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export const emptyRecord = () => ({ checklist: {}, serials: { panel: [], inverter: [], battery: [], meter: [] }, measures: {}, survey: {}, signature: null });

/** A record as stored or as sent, made safe: known items only, serials cleaned, a signature that is a PNG. */
export function cleanRecord(r) {
  const out = emptyRecord();
  for (const k of FIELD_ITEMS) {
    const v = r?.checklist?.[k];
    if (v && typeof v === "object" && typeof v.at === "string") out.checklist[k] = { at: v.at.slice(0, 30), by: String(v.by || "").slice(0, 80) };
  }
  for (const k of SERIAL_KINDS) out.serials[k] = cleanSerials(r?.serials?.[k]);
  for (const k of MEASURES) { const v = line(r?.measures?.[k], 40); if (v) out.measures[k] = v; }
  for (const k of MEASURE_OK) if (r?.measures?.[k] === true) out.measures[k] = true;
  const sv = r?.survey || {};
  if (SURVEY_ROOFS.includes(sv.roof)) out.survey.roof = sv.roof;
  if (SURVEY_SHADES.includes(sv.shade)) out.survey.shade = sv.shade;
  if (line(sv.board, 120)) out.survey.board = line(sv.board, 120);
  const notes = String(sv.notes ?? "").replace(/\r/g, "").trim().slice(0, 1000);
  if (notes) out.survey.notes = notes;
  const s = r?.signature;
  if (s && typeof s.png === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s.png) && s.png.length < 300_000) {
    out.signature = { png: s.png, name: String(s.name || "").slice(0, 120), at: String(s.at || "").slice(0, 30) };
  }
  return out;
}

/** Serial numbers from a list or from text (one per line, or separated by commas): trimmed, upper case, no repeats. */
export function cleanSerials(v) {
  const list = Array.isArray(v) ? v : String(v || "").split(/[\n,;]+/);
  const seen = new Set();
  const out = [];
  for (const x of list) {
    const s = String(x || "").trim().toUpperCase().replace(/\s+/g, "");
    if (!s || s.length > 60 || seen.has(s)) continue;
    seen.add(s); out.push(s);
    if (out.length >= 300) break;
  }
  return out;
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const later = (a, b) => (String(a?.at || "") >= String(b?.at || "") ? a : b);

/**
 * Three-way merge: the server's record now, the one the device started from, and the device's.
 * @returns {{ record: object, conflicts: string[] }}  conflicts: what both changed differently ("checklist.mount",
 *   "measures.riso", "survey.notes", "signature"); for each, the later change was kept
 */
export function mergeRecord(server, base, mine) {
  const S = cleanRecord(server), B = cleanRecord(base), M = cleanRecord(mine);
  const out = emptyRecord();
  const conflicts = [];
  for (const k of FIELD_ITEMS) {
    const s = S.checklist[k], b = B.checklist[k], m = M.checklist[k];
    const mineChanged = !same(m, b), serverChanged = !same(s, b);
    let v;
    if (mineChanged && serverChanged && !same(m, s)) {
      conflicts.push("checklist." + k);
      // a tick against an untick: the tick stands (work done is not undone by a stale phone)
      v = m && s ? later(m, s) : m || s;
    } else v = mineChanged ? m : s;
    if (v) out.checklist[k] = v;
  }
  for (const k of SERIAL_KINDS) {
    const s = S.serials[k], b = new Set(B.serials[k]), m = M.serials[k];
    const removedByMe = [...b].filter((x) => !m.includes(x));
    const added = m.filter((x) => !b.has(x));
    // the server's list, less what this device removed, plus what it added
    out.serials[k] = cleanSerials([...s.filter((x) => !removedByMe.includes(x)), ...added]);
  }
  // values with no time of their own: where both changed one, the one being saved now is the later
  for (const [part, keys] of [["measures", [...MEASURES, ...MEASURE_OK]], ["survey", SURVEY_KEYS]]) {
    for (const k of keys) {
      const s = S[part][k], b = B[part][k], m = M[part][k];
      const mineChanged = !same(m, b);
      if (mineChanged && !same(s, b) && !same(m, s)) conflicts.push(part + "." + k);
      const v = mineChanged ? m : s;
      if (v !== undefined) out[part][k] = v;
    }
  }
  const ms = !same(M.signature, B.signature), ss = !same(S.signature, B.signature);
  if (ms && ss && !same(M.signature, S.signature)) {
    conflicts.push("signature");
    out.signature = M.signature && S.signature ? later(M.signature, S.signature) : M.signature || S.signature;
  } else out.signature = ms ? M.signature : S.signature;
  return { record: out, conflicts };
}

const UNITS = { riso: ["MΩ", "МОм"], voc: ["V", "В"], earth: ["Ω", "Ом"], rcd: ["ms", "мс"] };
/** The unit a measurement is read in, as the language writes it. */
export const measureUnit = (k, lang) => (UNITS[k] || ["", ""])[lang === "ru" || lang === "uk" ? 1 : 0];
/** A measured value with its unit, unless the unit was typed too. */
export const measureText = (k, v, lang) => (/\d$/.test(String(v)) ? `${v}\u00a0${measureUnit(k, lang)}` : String(v));

/** How complete the record is, for the board and the handover: items done, serials typed, signed. */
export function recordProgress(r) {
  const c = cleanRecord(r);
  return {
    done: FIELD_ITEMS.filter((k) => c.checklist[k]).length, total: FIELD_ITEMS.length,
    serials: SERIAL_KINDS.reduce((n, k) => n + c.serials[k].length, 0), signed: !!c.signature,
  };
}
