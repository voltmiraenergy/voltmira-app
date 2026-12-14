// lib/offerModel.js — the structured form of an installer's proposal, shared by the reader, the editor and (later) the assessment.
//
// An offer is what the DOCUMENT says, value by value, each with where it was read and whether the person has confirmed it. Nothing
// here judges anything: that is the assessment's job, and it only ever sees what the person confirmed. A value the person typed is
// marked as theirs (`kind: "user"`), never as read from the document.
//
//   Field  = { value, source: { kind, page, label, quote, check }, confirmed }
//     kind   "proposal" (read from the document), "scan" (read from an image), "user" (typed)
//     page   the page number, or the sheet's number; label: the sheet's name or "CSV" ("" for a PDF page)
//     quote  the words printed there, verbatim
//     check  "verified" (quote found and the value in it), "quote_only" (quote found, value not in it), "unverified" (quote not found),
//            "scan" (read from an image: nothing to compare), "unreadable" (its page could not be read), or null (typed)
//     doc    (only on a reading) the document of the check it was read from: "D1", "D2", ... (see `documents` below)
//   _orig  only on a value the person CHANGED after it was read from a document: { value, source } of the reading, kept so the change is
//          visible and travels with the check (it is signed with the result and saved with it). The assessment uses `value` only.
//   conflict  only when two documents of the check give different values for the same thing: [{ value, source }, ...] (2 to 4 readings).
//          The value stays empty until the person picks one of them or types their own: nothing is picked for them (lib/docMerge.js).
//
// `reader` (optional) names the model and the prompt version that read the offer (lib/offerReader.js), for the run manifest.
// `documents` (optional) lists the files the check was made from: { id, role, name, kind, mode, sha256, pages, read }. Never the file itself.
// `datasheets` (optional) the equipment values read from datasheets (or from a datasheet page of the offer): { doc, kind, maker, model, models,
//          values: { key: Field }, units }. `siteLocality` and `layout` (optional): the place and the string layout the offer prints.
// A line may carry `registerPick`: which model of VoltMira's equipment register the person said it is, or "none" (lib/equipmentLines.js).
// Optional parts are present only when they hold something, so an offer without them is exactly what it was before they existed.
//
// Pure; runs in the browser and in Node. Everything a browser sends is cleaned by normalizeOffer before it is used.
import { cleanText } from "./docLimits.js";
import { numbersIn } from "./studyPages.js";
import { cleanPick } from "./equipmentLines.js";

export const OFFER_VERSION = 1;
export const CATEGORIES = ["panel", "inverter", "battery", "mounting", "cabling", "protection", "monitoring", "installation", "permit", "other"];
export const RATING_UNITS = ["Wp", "W", "kW", "kWp", "kWh", "Ah", "V", "none"];
export const CURRENCIES = ["MDL", "RON", "EUR", "USD"];
export const TOPOLOGIES = ["on_grid", "hybrid", "off_grid", "unknown"];
/**
 * Where the panels go, when the offer says: on a roof (on rails or frames), built into the roof (in place of tiles), or on the ground.
 * PVGIS knows two cases (engine/pvgis.js MOUNTING_PLACES): built into the roof is its "building" case, every other its free-standing one.
 */
export const MOUNTINGS = ["roof", "roof_integrated", "ground", "unknown"];
/** The PVGIS mounting case of an offer's mounting. */
export const pvgisMounting = (m) => (m === "roof_integrated" ? "building" : "free");
/** What a complete proposal usually says something about; each gets "included", "excluded" or "not_stated". */
export const SCOPE_ITEMS = ["mounting", "cabling", "dc_protection", "ac_protection", "earthing", "monitoring", "meter", "grid_application", "permits", "commissioning", "documents", "maintenance"];
export const SCOPE_STATUS = ["included", "excluded", "not_stated"];
export const MAX_LINES = 80;
const KINDS = ["proposal", "scan", "user"];
const CHECKS = ["verified", "quote_only", "unverified", "scan", "unreadable"];

/** The documents of one check. */
export const MAX_DOCS = 6;
export const DOC_ROLES = ["offer", "datasheet", "bill", "other"];
export const DOC_KINDS = ["pdf", "xlsx", "csv", "image"];
/** A document's id in a check, "D1" to "D9", or null. */
export const docId = (v) => (typeof v === "string" && /^D[1-9]$/.test(v) ? v : null);

/** Datasheet values: for each kind of equipment, key -> [lowest, highest] a reading of it can be (outside, it is not a reading of that key). */
export const SHEET_KINDS = ["module", "inverter", "battery"];
export const SHEET_KEYS = {
  module: { pmaxW: [50, 1000], vocV: [5, 120], vmpV: [5, 100], iscA: [1, 30], impA: [1, 30], tcVoc: [-500, 0], tcIsc: [0, 100], tcPmax: [-1, 0], noctC: [30, 60], maxSystemV: [100, 2000], efficiencyPct: [5, 30] },
  inverter: { acKw: [0.3, 2000], maxDcV: [50, 1600], mpptMinV: [20, 1200], mpptMaxV: [50, 1500], startV: [20, 1000], mpptCount: [1, 30], maxInputA: [1, 100], maxIscA: [1, 150], maxDcKw: [0.3, 3000], phases: [1, 3] },
  battery: { usableKwh: [0.5, 2000], nominalKwh: [0.5, 2000], nominalV: [12, 1500], maxChargeKw: [0.1, 2000], maxDischargeKw: [0.1, 2000], cycles: [100, 20000], dodPct: [50, 100] },
};
/** The unit a temperature coefficient is printed in (°C and K steps are the same size; the unit is kept as printed). */
export const TC_UNITS = ["%/K", "%/°C", "mV/K", "mV/°C", "V/K", "V/°C", "mA/K", "mA/°C", "none"];
export const MAX_SHEETS = 8;

const num = (v, lo, hi) => {
  if (v === "" || v == null) return null;
  const n = typeof v === "number" ? v : parseNumberLoose(String(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const txt = (v, max = 120) => cleanText(String(v ?? "").replace(/\s+/g, " ").trim(), max);
const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt);

/** A number as typed by a person: "1 150,50", "1.150,50", "1,150.50", "1150.5". A lone separator before exactly three digits is read as thousands. */
export function parseNumberLoose(s, { lone = "thousands" } = {}) {
  let t = String(s ?? "").replace(/[\s  ']/g, "");
  if (!t || !/^[+-]?[\d.,]+$/.test(t)) return NaN;
  const dots = (t.match(/\./g) || []).length, commas = (t.match(/,/g) || []).length;
  if (dots && commas) {
    const dec = t.lastIndexOf(".") > t.lastIndexOf(",") ? "." : ",";
    t = t.split(dec === "." ? "," : ".").join("").replace(dec, ".");
  } else if (dots > 1 || commas > 1) {
    t = t.replace(/[.,]/g, "");
  } else if (dots === 1 || commas === 1) {
    const sep = dots ? "." : ",", [a, b] = t.split(sep);
    t = b.length === 3 && a.replace(/^[+-]/, "").length <= 3 && Number(a) !== 0 && lone === "thousands" ? a + b : a + "." + b;
  }
  return Number(t);
}

const source = (s, hasValue) => {
  const o = s && typeof s === "object" ? s : {};
  const kind = oneOf(o.kind, KINDS, hasValue ? "user" : null);
  const page = Number.isInteger(o.page) && o.page > 0 && o.page < 1000 ? o.page : null;
  const doc = kind === "proposal" || kind === "scan" ? docId(o.doc) : null;
  return { kind, page, label: txt(o.label, 60), quote: txt(o.quote, 300), check: kind === "user" ? null : oneOf(o.check, CHECKS, null), ...(doc ? { doc } : {}) };
};

/** The readings two or more documents disagree on (each made safe like the field's own value), or null. Only readings, never typed values. */
function conflictOf(o, clean) {
  const c = o && o.conflict;
  if (!Array.isArray(c) || c.length < 2) return null;
  const alts = [];
  for (const a of c.slice(0, 4)) {
    const value = clean(a && a.value);
    const s = source(a && a.source, true);
    if (value != null && (s.kind === "proposal" || s.kind === "scan")) alts.push({ value, source: s });
  }
  return alts.length >= 2 ? alts : null;
}

/**
 * The reading a person changed, kept beside their value: only when the value is now theirs and the original was read from a document
 * (never a typed value presented as a reading). `clean` makes the original value safe the same way as the field's own.
 */
function origOf(o, src, clean) {
  const g = o && o._orig;
  if (!g || typeof g !== "object" || Array.isArray(g) || src.kind !== "user") return null;
  const value = clean(g.value);
  if (value == null) return null;
  const s = source(g.source, true);
  return s.kind === "proposal" || s.kind === "scan" ? { value, source: s } : null;
}

/** A clean Field from whatever came in: a bare number, or { value, source, confirmed, _orig }. */
function field(raw, lo, hi) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : { value: raw };
  const value = num(o.value, lo, hi);
  const src = source(o.source, value != null || !!o._orig);
  const orig = origOf(o, src, (v) => num(v, lo, hi));
  const conflict = conflictOf(o, (v) => num(v, lo, hi));
  return { value, source: src, confirmed: !!o.confirmed && value != null, ...(orig ? { _orig: orig } : {}), ...(conflict ? { conflict } : {}) };
}
function textField(raw, max = 120) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : { value: raw };
  const value = txt(o.value, max) || null;
  const src = source(o.source, value != null || !!o._orig);
  const orig = origOf(o, src, (v) => txt(v, max) || null);
  const conflict = conflictOf(o, (v) => txt(v, max) || null);
  return { value, source: src, confirmed: !!o.confirmed && value != null, ...(orig ? { _orig: orig } : {}), ...(conflict ? { conflict } : {}) };
}

/** True when a Field holds anything worth keeping: a value, a reading the person changed, or readings that disagree. */
const holds = (f) => f.value != null || !!f._orig || !!f.conflict;

/** The documents a check was made from: what they are, never what they contain. */
function documentsOf(list) {
  const out = [];
  for (const d of (Array.isArray(list) ? list : []).slice(0, MAX_DOCS)) {
    if (!d || typeof d !== "object") continue;
    const id = docId(d.id);
    if (!id || out.some((x) => x.id === id)) continue;
    out.push({
      id, role: oneOf(d.role, DOC_ROLES, "other"), name: txt(d.name, 160), kind: oneOf(d.kind, DOC_KINDS, "pdf"), mode: d.mode === "image" ? "image" : "text",
      sha256: typeof d.sha256 === "string" && /^[0-9a-f]{64}$/.test(d.sha256) ? d.sha256 : null,
      pages: Number.isInteger(d.pages) && d.pages >= 0 && d.pages < 1000 ? d.pages : 0, read: d.read === true,
    });
  }
  return out;
}

/** A model name as a datasheet prints it, made safe: letters, digits and the separators models use. */
export const modelName = (v) => txt(String(v ?? "").replace(/[^\p{L}\p{N} ./+_()-]/gu, " "), 60);

/** One datasheet reading: the values of the kind of equipment it describes, each a Field. */
function sheetOf(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const kind = oneOf(r.kind, SHEET_KINDS, null);
  if (!kind) return null;
  const v = r.values && typeof r.values === "object" ? r.values : {};
  const u = r.units && typeof r.units === "object" ? r.units : {};
  const values = Object.fromEntries(Object.entries(SHEET_KEYS[kind]).map(([k, [lo, hi]]) => [k, field(v[k], lo, hi)]));
  return {
    doc: docId(r.doc), kind, maker: txt(r.maker, 60), model: modelName(r.model),
    models: (Array.isArray(r.models) ? r.models : []).slice(0, 12).map(modelName).filter(Boolean),
    values,
    ...(kind === "module" ? { units: { tcVoc: oneOf(u.tcVoc, TC_UNITS, "none"), tcIsc: oneOf(u.tcIsc, TC_UNITS, "none"), tcPmax: oneOf(u.tcPmax, TC_UNITS, "none") } } : {}),
  };
}

export function emptyField() { return { value: null, source: { kind: null, page: null, label: "", quote: "", check: null }, confirmed: false }; }

export function emptyLine(category = "other") {
  return { id: "", category, description: "", maker: "", model: "", quantity: emptyField(), unitRating: emptyField(), ratingUnit: "none", unitPrice: emptyField(), lineTotal: emptyField(), warrantyYears: emptyField(), owned: false, page: null, label: "", quote: "" };
}

export function emptyOffer() {
  const scope = Object.fromEntries(SCOPE_ITEMS.map((k) => [k, { status: "not_stated", source: source(null, false) }]));
  return {
    version: OFFER_VERSION, origin: "manual", fileName: "", language: "",
    currency: textField(null, 4), vatIncluded: { value: null, source: source(null, false), confirmed: false }, vatRatePct: emptyField(),
    topology: "unknown", seller: textField(null, 120),
    stated: { dcKwp: emptyField(), acKw: emptyField(), batteryKwhUsable: emptyField(), batteryKwhNominal: emptyField(), batteryPowerKw: emptyField(), priceTotal: emptyField() },
    lines: [],
    claims: { annualKwh: emptyField(), annualSavings: emptyField(), paybackYears: emptyField(), selfConsumptionPct: emptyField(), tariffPerKwh: emptyField() },
    terms: {
      warrantyPanelProductYears: emptyField(), warrantyPanelPerformanceYears: emptyField(), warrantyPanelPerformancePct: emptyField(),
      warrantyInverterYears: emptyField(), warrantyBatteryYears: emptyField(), warrantyBatteryCyclesOrPct: emptyField(),
      workmanshipYears: emptyField(), validityDays: emptyField(), deliveryWeeks: emptyField(), payment: [],
    },
    scope, notes: "",
  };
}

function line(raw, i) {
  const r = raw && typeof raw === "object" ? raw : {};
  return {
    id: "L" + (i + 1),
    category: oneOf(r.category, CATEGORIES, "other"),
    description: txt(r.description, 160), maker: txt(r.maker, 60), model: txt(r.model, 80),
    quantity: field(r.quantity, 0, 100000), unitRating: field(r.unitRating, 0, 1e7), ratingUnit: oneOf(r.ratingUnit, RATING_UNITS, "none"),
    unitPrice: field(r.unitPrice, 0, 1e9), lineTotal: field(r.lineTotal, 0, 1e10), warrantyYears: field(r.warrantyYears, 0, 60),
    owned: !!r.owned,
    page: Number.isInteger(r.page) && r.page > 0 && r.page < 1000 ? r.page : null, label: txt(r.label, 60), quote: txt(r.quote, 300),
    // the person's answer to "Is this the panel in your offer?" (lib/equipmentLines.js), only when there is one
    ...(cleanPick(r.registerPick) ? { registerPick: cleanPick(r.registerPick) } : {}),
  };
}

/** Whatever a browser or a reader sent, as a clean offer. Unknown keys are dropped; numbers outside any sane range become empty. */
export function normalizeOffer(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const st = r.stated || {}, cl = r.claims || {}, tm = r.terms || {}, sc = r.scope || {};
  const money = (v) => field(v, 0, 1e10);
  const cur = textField(r.currency, 4);
  const vat = r.vatIncluded && typeof r.vatIncluded === "object" ? r.vatIncluded : { value: r.vatIncluded };
  const vatSrc = source(vat.source, typeof vat.value === "boolean" || !!vat._orig);
  const vatOrig = origOf(vat, vatSrc, (v) => (typeof v === "boolean" ? v : null));
  const reader = r.reader && typeof r.reader === "object" && !Array.isArray(r.reader) && txt(r.reader.model, 60) ? { model: txt(r.reader.model, 60), prompt: txt(r.reader.prompt, 40) || null } : null;
  const vatConflict = conflictOf(vat, (v) => (typeof v === "boolean" ? v : null));
  const documents = documentsOf(r.documents);
  const datasheets = (Array.isArray(r.datasheets) ? r.datasheets : []).slice(0, MAX_SHEETS).map(sheetOf).filter(Boolean);
  const locality = textField(r.siteLocality, 80);
  const ly = r.layout && typeof r.layout === "object" ? r.layout : {};
  const layout = { modulesPerString: field(ly.modulesPerString, 1, 60), strings: field(ly.strings, 1, 200), mpptsUsed: field(ly.mpptsUsed, 1, 40), phases: field(ly.phases, 1, 3) };
  return {
    version: OFFER_VERSION,
    origin: oneOf(r.origin, ["manual", "pdf", "xlsx", "csv", "scan", "demo"], "manual"), fileName: txt(r.fileName, 160), language: oneOf(r.language, ["ro", "ru", "en"], ""),
    ...(reader ? { reader } : {}),
    ...(documents.length ? { documents } : {}),
    ...(holds(locality) ? { siteLocality: locality } : {}),
    ...(Object.values(layout).some(holds) ? { layout } : {}),
    ...(datasheets.length ? { datasheets } : {}),
    currency: { ...cur, value: CURRENCIES.includes(String(cur.value).toUpperCase()) ? String(cur.value).toUpperCase() : null },
    vatIncluded: { value: typeof vat.value === "boolean" ? vat.value : null, source: vatSrc, confirmed: !!vat.confirmed && typeof vat.value === "boolean", ...(vatOrig ? { _orig: vatOrig } : {}), ...(vatConflict ? { conflict: vatConflict } : {}) },
    vatRatePct: field(r.vatRatePct, 0, 100),
    topology: oneOf(r.topology, TOPOLOGIES, "unknown"),
    // only when it is known, so an offer that says nothing about it keeps the shape it always had
    ...(oneOf(r.mounting, MOUNTINGS, "unknown") !== "unknown" ? { mounting: oneOf(r.mounting, MOUNTINGS, "unknown") } : {}),
    seller: textField(r.seller, 120),
    stated: {
      dcKwp: field(st.dcKwp, 0, 1e5), acKw: field(st.acKw, 0, 1e5), batteryKwhUsable: field(st.batteryKwhUsable, 0, 1e5),
      batteryKwhNominal: field(st.batteryKwhNominal, 0, 1e5), batteryPowerKw: field(st.batteryPowerKw, 0, 1e5), priceTotal: money(st.priceTotal),
    },
    lines: (Array.isArray(r.lines) ? r.lines : []).slice(0, MAX_LINES).map(line),
    claims: {
      annualKwh: field(cl.annualKwh, 0, 1e8), annualSavings: money(cl.annualSavings), paybackYears: field(cl.paybackYears, 0, 100),
      selfConsumptionPct: field(cl.selfConsumptionPct, 0, 100), tariffPerKwh: field(cl.tariffPerKwh, 0, 1e4),
    },
    terms: {
      warrantyPanelProductYears: field(tm.warrantyPanelProductYears, 0, 60), warrantyPanelPerformanceYears: field(tm.warrantyPanelPerformanceYears, 0, 60),
      warrantyPanelPerformancePct: field(tm.warrantyPanelPerformancePct, 0, 100), warrantyInverterYears: field(tm.warrantyInverterYears, 0, 60),
      warrantyBatteryYears: field(tm.warrantyBatteryYears, 0, 60), warrantyBatteryCyclesOrPct: field(tm.warrantyBatteryCyclesOrPct, 0, 1e6),
      workmanshipYears: field(tm.workmanshipYears, 0, 60), validityDays: field(tm.validityDays, 0, 3650), deliveryWeeks: field(tm.deliveryWeeks, 0, 520),
      payment: (Array.isArray(tm.payment) ? tm.payment : []).slice(0, 8).map((p) => ({ pct: num(p && p.pct, 0, 100), when: txt(p && p.when, 80), source: source(p && p.source, true) })).filter((p) => p.pct != null),
    },
    scope: Object.fromEntries(SCOPE_ITEMS.map((k) => {
      const e = sc[k] && typeof sc[k] === "object" ? sc[k] : {};
      const status = oneOf(e.status, SCOPE_STATUS, "not_stated");
      const src = source(e.source, status !== "not_stated" || !!e._orig);
      // the person changed what the offer was read to say about this item: the reading stays beside it
      const g = e._orig && typeof e._orig === "object" ? e._orig : null;
      const gs = g ? source(g.source, true) : null;
      const orig = g && src.kind === "user" && SCOPE_STATUS.includes(g.status) && (gs.kind === "proposal" || gs.kind === "scan") ? { status: g.status, source: gs } : null;
      // two documents disagree on whether it is included: the readings, each with its source; the status stays "not stated" until the person picks
      const alts = (Array.isArray(e.conflict) ? e.conflict.slice(0, 4) : [])
        .map((a) => ({ status: a && a.status, source: source(a && a.source, true) }))
        .filter((a) => (a.status === "included" || a.status === "excluded") && (a.source.kind === "proposal" || a.source.kind === "scan"));
      return [k, { status, source: src, ...(orig ? { _orig: orig } : {}), ...(alts.length >= 2 ? { conflict: alts } : {}) }];
    })),
    notes: txt(r.notes, 400),
  };
}

/** A rating in watts or kilowatts as kilowatts; null for any other unit. */
export function toKw(value, unit) {
  if (value == null || value === "") return null;
  const v = Number(value);
  if (!Number.isFinite(v)) return null;
  if (unit === "Wp" || unit === "W") return v / 1000;
  if (unit === "kW" || unit === "kWp") return v;
  return null;
}

const sum = (a) => a.reduce((s, x) => s + x, 0);

/**
 * What the equipment lines add up to, from the values as they stand (confirmed or not): the check against what the proposal states
 * is the assessment's. Any line missing a quantity or a rating is counted in `incomplete`, never guessed.
 */
export function offerTotals(offer) {
  const lines = (offer && offer.lines) || [];
  const rated = (cat, toBase) => {
    const own = lines.filter((l) => l.category === cat && !l.owned);
    const parts = [], missing = [];
    for (const l of own) {
      const q = l.quantity.value, r = toBase(l.unitRating.value, l.ratingUnit);
      if (q != null && r != null) parts.push(q * r); else missing.push(l.id);
    }
    return { value: parts.length ? Math.round(sum(parts) * 1000) / 1000 : null, lines: own.length, incomplete: missing };
  };
  const priced = lines.filter((l) => l.lineTotal.value != null);
  return {
    dcKwp: rated("panel", toKw),
    acKw: rated("inverter", toKw),
    batteryKwh: rated("battery", (v, u) => (u === "kWh" && Number.isFinite(Number(v)) ? Number(v) : null)),
    linesTotal: priced.length ? Math.round(sum(priced.map((l) => l.lineTotal.value)) * 100) / 100 : null,
    pricedLines: priced.length, lines: lines.length,
  };
}

const close = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b), 1e-9);

/**
 * Does quantity x unit price give the line total, within `tol`? And if a number was read in the wrong format ("12.000" as 12), is
 * there exactly one reading of the numbers printed in the row that makes the arithmetic hold? That reading is OFFERED, never applied.
 * @returns {{ status: "consistent"|"inconsistent"|"unknown", suggestion?: {quantity?:number, unitPrice?:number, lineTotal?:number} }}
 */
export function checkLineMath(l, tol = 0.01) {
  const q = l.quantity.value, u = l.unitPrice.value, t = l.lineTotal.value;
  if (q == null || u == null || t == null) return { status: "unknown" };
  if (close(q * u, t, tol)) return { status: "consistent" };
  const cands = [...new Set(numbersIn(l.quote || ""))].filter((n) => n > 0).slice(0, 14);
  // a fix changes ONE of the three numbers to another number printed in the row so that the arithmetic holds; exactly one such fix is offered
  const fixes = [];
  for (const c of cands) if (c !== u && close(q * c, t, tol)) fixes.push({ quantity: q, unitPrice: c, lineTotal: t });
  for (const c of cands) if (c !== t && close(q * u, c, tol)) fixes.push({ quantity: q, unitPrice: u, lineTotal: c });
  for (const c of cands) if (c !== q && Number.isInteger(c) && c <= 100000 && close(c * u, t, tol)) fixes.push({ quantity: c, unitPrice: u, lineTotal: t });
  const uniq = [...new Map(fixes.map((f) => [`${f.quantity}|${f.unitPrice}|${f.lineTotal}`, f])).values()];
  return uniq.length === 1 ? { status: "inconsistent", suggestion: uniq[0] } : { status: "inconsistent" };
}
