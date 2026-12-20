// lib/evalOffers.js: the arithmetic of the proposal reader's evaluation (scripts/eval-offers.mjs): how an extracted offer is compared
// with a hand-labelled truth file, what counts as a silent error, how wrong values are classed, the two gates, and the report.
//
// Pure and tested. The script does the file reading and the model call. The report holds counts and field names only, never text,
// names, filenames or values from a document: sample numbers are anonymous indexes.
//
// Truth files are plain (no sources): a number or text where the document states it, null where it does not. A value the reader
// returns where the truth is null is an unsupported value (made up or taken from the wrong place), which counts as an error.
//
// TWO GATES (docs/verify/reader-evaluation.md; G1 and G2 in docs/verify/10-of-10-product-audit.md):
//   GATE        the pilot gate. Passing it lets lib/readerStatus.js say `validated`, which lets production read offers (lib/offerRoute.js).
//               It does NOT allow any statement of accuracy.
//   CLAIM_GATE  the accuracy-claim gate: the same measures on at least 50 offers, scans, photos and document sets included. Only then may a
//               page, a report or a message state how accurate the reading is (lib/readerStatus.js `accuracyClaim`).
// The numbers are proposals and are the owner's to change.
import { normId } from "@voltmira/engine/equipment";

export const GATE = { minSamples: 8, minPdf: 4, minXlsx: 2, minImage: 2, minSets: 0, overall: 0.95, perField: 0.9, minCasesPerField: 3, silentErrors: 0 };
export const CLAIM_GATE = { minSamples: 50, minPdf: 20, minXlsx: 5, minImage: 10, minSets: 5, overall: 0.95, perField: 0.9, minCasesPerField: 10, silentErrors: 0 };

/** Sample formats: a text PDF, a workbook or a CSV (text); a photo or a scanned document as page images (image); several documents (set). */
export const FORMATS = ["pdf", "xlsx", "csv", "photo", "scan", "set"];
export const groupOf = (format) => (format === "photo" || format === "scan" ? "image" : format === "set" ? "set" : "text");
export const GROUPS = ["text", "image", "set"];

/** The critical fields: what an assessment would stand on. [id, label, kind] */
export const FIELDS = [
  ["seller", "Installer's name", "name"],
  ["currency", "Currency", "text"],
  ["vatIncluded", "VAT included", "bool"],
  ["stated.priceTotal", "Total price", "number"],
  ["stated.dcKwp", "DC capacity (kWp)", "number"],
  ["stated.acKw", "AC capacity (kW)", "number"],
  ["stated.batteryKwhUsable", "Battery usable (kWh)", "number"],
  ["claims.annualKwh", "Promised annual production (kWh)", "number"],
  ["claims.annualSavings", "Promised annual saving", "number"],
  ["claims.paybackYears", "Promised payback (years)", "number"],
  ["terms.warrantyPanelProductYears", "Panel product warranty (years)", "number"],
  ["terms.warrantyPanelPerformanceYears", "Panel performance warranty (years)", "number"],
  ["terms.warrantyInverterYears", "Inverter warranty (years)", "number"],
  ["terms.warrantyBatteryYears", "Battery warranty (years)", "number"],
  ["panels.count", "Number of panels", "number"],
  ["panels.unitWp", "Panel power (Wp)", "number"],
  ["inverters.count", "Number of inverters", "number"],
  ["inverters.acKw", "Inverter AC power in total (kW)", "number"],
  ["batteries.count", "Number of batteries", "number"],
  ["batteries.kwh", "Battery capacity in total (kWh)", "number"],
  ["payment.pcts", "Payment schedule (percentages)", "list"],
  ["lines.found", "Itemised lines found", "line"],
  ["lines.quantity", "Quantity on each line", "number"],
  ["lines.unitPrice", "Unit price on each line", "number"],
  ["lines.lineTotal", "Total on each line", "number"],
  ["lines.maker", "Maker on each line", "name"],
  ["lines.model", "Model on each line (as the equipment register matches it)", "model"],
  ["documents.association", "Value placed in the right document (document sets)", "doc"],
];
export const FIELD_IDS = FIELDS.map((f) => f[0]);
/**
 * Fields a proposal may never state (or that the lines already cover), or that only some samples have (document sets): reported, and held to
 * the accuracy bar only when they have enough cases.
 */
export const SECONDARY = new Set(["stated.acKw", "stated.batteryKwhUsable", "terms.warrantyPanelPerformanceYears", "terms.warrantyBatteryYears", "seller", "lines.maker", "documents.association"]);

export const TAXONOMY = ["units_or_number_format", "table_split", "quantity", "currency_or_vat", "model_or_name", "wrong_document", "unsupported_value", "missing_value", "other"];

/** The check states the review screen marks: a value shown with one of these is not presented as found in the document. */
const UNCHECKED = new Set(["unverified", "quote_only", "scan"]);
/** Every check state a value can carry (lib/offerModel.js), and "none" for a value without one, in the order the report lists them. */
export const CHECK_STATES = ["verified", "quote_only", "unverified", "scan", "unreadable", "none"];
const LINE_CATEGORIES = ["panel", "inverter", "battery", "mounting", "cabling", "protection", "monitoring", "installation", "permit", "other"];
const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;
const TEXT_FILE = /\.(pdf|xlsx|csv)$/i;

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const num = (v) => (isNum(v) ? v : null);
const same = (a, b) => isNum(a) && isNum(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a));
const at = (o, path) => path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
const blank = (v) => v == null || (typeof v === "string" && v.trim() === "");
/** A company or maker name, compared without case, accents, spaces or punctuation ("S.R.L." and "SRL" are the same). */
const normName = (s) => String(s).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** A model, compared the way the equipment register looks it up (engine/equipment normId): letters and digits only. */
const sameModel = (a, b) => !blank(a) && !blank(b) && normId(a) !== "" && normId(a) === normId(b);
const isScalar = (id, kind) => kind !== "list" && kind !== "line" && kind !== "doc" && !/^(panels|inverters|batteries|lines)\./.test(id);

const toWp = (v, u) => (v == null ? null : u === "Wp" || u === "W" ? v : u === "kW" || u === "kWp" ? v * 1000 : null);
const toKw = (v, u) => (v == null ? null : u === "kW" || u === "kWp" ? v : u === "Wp" || u === "W" ? v / 1000 : null);
const toKwh = (v, u) => (v == null ? null : u === "kWh" ? v : null);

/** A value with the evidence the review screen would show beside it. `warn` is true when the screen would mark it; `doc` the document it was read from. */
const cell = (value, check = null, warn = false, doc = null) => ({ value, check, warn, doc });

/** One side of a comparison as scalars, lines and payments, whether it came from a truth file (plain) or from the reader (Fields). */
function view(src, { reading, flags = [] }) {
  const get = (path) => {
    const x = at(src, path);
    if (!reading) return cell(blank(x) ? null : x);
    const f = x && typeof x === "object" ? x : { value: x };
    const s = f.source || null;
    // two documents that disagree: the page leaves the value empty and offers each reading, with its document, for the person to choose
    const alts = blank(f.value) && Array.isArray(f.conflict)
      ? f.conflict.map((a) => ({ value: a ? a.value : null, check: a && a.source ? a.source.check : null, doc: (a && a.source && a.source.doc) || null })).filter((a) => !blank(a.value))
      : [];
    if (alts.length) return { ...cell(alts[0].value, alts[0].check, true, alts[0].doc), alts };
    // the screen marks a value whose quote did not hold it, a value the reader flagged, and a value two documents disagree on
    const warn = UNCHECKED.has(s && s.check) || flags.some((fl) => fl.field && fl.field === path.split(".").pop()) || !!f.conflict;
    return cell(blank(f.value) ? null : f.value, s ? s.check : null, warn, (s && s.doc) || null);
  };
  const scalars = {};
  for (const [id, , kind] of FIELDS) if (isScalar(id, kind)) scalars[id] = get(id);

  const lines = (Array.isArray(src && src.lines) ? src.lines : []).map((l, i) => {
    const fv = (k) => {
      const x = l[k];
      if (!reading) return cell(x === undefined ? null : x);
      const f = x && typeof x === "object" ? x : { value: x };
      const s = f.source || null;
      return cell(f.value === undefined ? null : f.value, s ? s.check : null, UNCHECKED.has(s && s.check) || !!f.conflict, (s && s.doc) || null);
    };
    const id = reading ? l.id : "L" + (i + 1);
    const flagged = reading && flags.some((fl) => fl.line === id);
    const quantity = fv("quantity"), unitRating = fv("unitRating"), unitPrice = fv("unitPrice"), lineTotal = fv("lineTotal");
    return {
      id, flagged, category: l.category || "other", owned: !!l.owned, ratingUnit: l.ratingUnit || "none",
      maker: blank(l.maker) ? null : String(l.maker), model: blank(l.model) ? null : String(l.model),
      quantity, unitRating, unitPrice, lineTotal,
      doc: quantity.doc || unitPrice.doc || lineTotal.doc || unitRating.doc || null,
    };
  });
  const payment = (Array.isArray(src && src.terms && src.terms.payment) ? src.terms.payment : []).map((p) => num(p && p.pct)).filter((p) => p != null).sort((a, b) => a - b);
  return { scalars, lines, payment, reading };
}
export const truthView = (t) => view(t, { reading: false });
export const offerView = (o, flags) => view(o, { reading: true, flags });

/** Totals taken from the lines of one category (the same rule for the truth and for the reading). */
function derived(v) {
  const out = {};
  const part = (cat) => v.lines.filter((l) => l.category === cat && !l.owned);
  const sum = (ls, f) => {
    const vals = ls.map(f);
    if (!ls.length || vals.some((x) => x == null)) return cell(null);
    const bad = ls.some((l) => l.quantity.warn || l.unitRating.warn || l.flagged);
    const checks = ls.flatMap((l) => [l.quantity.check, l.unitRating.check]).filter(Boolean);
    return cell(vals.reduce((a, b) => a + b, 0), checks.find((c) => UNCHECKED.has(c)) || checks[0] || null, bad);
  };
  const panels = part("panel"), inv = part("inverter"), bat = part("battery");
  const qty = (ls) => (ls.length ? sum(ls, (l) => num(l.quantity.value)) : cell(null));
  out["panels.count"] = qty(panels);
  const main = [...panels].sort((a, b) => (num(b.quantity.value) || 0) - (num(a.quantity.value) || 0))[0];
  out["panels.unitWp"] = main ? cell(toWp(num(main.unitRating.value), main.ratingUnit), main.unitRating.check, main.unitRating.warn || main.flagged) : cell(null);
  out["inverters.count"] = qty(inv);
  out["inverters.acKw"] = sum(inv, (l) => (num(l.quantity.value) != null && toKw(num(l.unitRating.value), l.ratingUnit) != null ? l.quantity.value * toKw(l.unitRating.value, l.ratingUnit) : null));
  out["batteries.count"] = qty(bat);
  out["batteries.kwh"] = sum(bat, (l) => (num(l.quantity.value) != null && toKwh(num(l.unitRating.value), l.ratingUnit) != null ? l.quantity.value * toKwh(l.unitRating.value, l.ratingUnit) : null));
  return out;
}

/** The status of one comparison. Empty text counts as nothing. */
function judge(kind, truth, got) {
  const t = blank(truth) ? null : truth, g = blank(got) ? null : got;
  if (t == null && g == null) return null; // nothing stated, nothing returned: not a case
  if (t == null) return "unsupported";
  if (g == null) return "missing";
  if (kind === "number") return same(t, g) ? "correct" : "wrong";
  if (kind === "bool") return t === g ? "correct" : "wrong";
  if (kind === "text") return String(t).toUpperCase() === String(g).toUpperCase() ? "correct" : "wrong";
  if (kind === "name") return normName(t) !== "" && normName(t) === normName(g) ? "correct" : "wrong";
  if (kind === "model") return sameModel(t, g) ? "correct" : "wrong";
  return "wrong";
}

/**
 * A value two documents disagree on, as the evaluation counts it: the reading that matches the truth if one does (the page offered the right
 * value, marked, for the person to choose), else the first. Always marked, so never a silent error.
 */
function resolve(kind, t, g) {
  if (!g || !g.alts) return g;
  const a = g.alts.find((x) => judge(kind, t.value, x.value) === "correct") || g.alts[0];
  return cell(a.value, a.check, true, a.doc);
}

/** Lines matched one to one: same category and at least one other value equal (the model counts); the best match first. */
export function matchLines(tl, rl) {
  const used = new Set(), pairs = [];
  const cand = [];
  for (const [i, t] of tl.entries()) for (const [j, r] of rl.entries()) {
    if (t.category !== r.category) continue;
    const s = [
      same(t.quantity.value, r.quantity.value), same(t.unitPrice.value, r.unitPrice.value), same(t.lineTotal.value, r.lineTotal.value),
      same(toWp(t.unitRating.value, t.ratingUnit) ?? toKwh(t.unitRating.value, t.ratingUnit), toWp(r.unitRating.value, r.ratingUnit) ?? toKwh(r.unitRating.value, r.ratingUnit)),
      sameModel(t.model, r.model),
    ].filter(Boolean).length;
    if (s >= 2 || (s >= 1 && (tl.filter((x) => x.category === t.category).length === 1 || rl.filter((x) => x.category === r.category).length === 1))) cand.push({ i, j, s });
  }
  cand.sort((a, b) => b.s - a.s || a.i - b.i);
  const ti = new Set();
  for (const c of cand) if (!ti.has(c.i) && !used.has(c.j)) { ti.add(c.i); used.add(c.j); pairs.push([c.i, c.j]); }
  return { pairs, missing: tl.map((_, i) => i).filter((i) => !ti.has(i)), extra: rl.map((_, j) => j).filter((j) => !used.has(j)) };
}

/**
 * Whether each value of a document set was placed in the document that states it. Only for values the reader returned (a value not
 * returned is already counted as missing in its own field). `docOf` in the truth file gives the document's number (1 = the first in
 * `documents`); "lines" is one number for all lines or one per truth line. A value with no document, or with another, is wrong_document.
 */
function associationRows(truth, tv, ov, pairs) {
  const docOf = truth && truth.format === "set" && truth.docOf && typeof truth.docOf === "object" ? truth.docOf : null;
  if (!docOf) return [];
  const rows = [];
  const want = (n) => (Number.isInteger(n) && n > 0 ? "D" + n : null);
  const one = (t, g) => {
    if (!t || g.value == null) return;
    const ok = g.doc === t;
    rows.push({ field: "documents.association", kind: "doc", status: ok ? "correct" : "wrong", warned: !!g.warn, check: g.check, truth: t, got: g.doc || null, taxonomy: ok ? null : "wrong_document" });
  };
  const kindOf = Object.fromEntries(FIELDS.map(([id, , kind]) => [id, kind]));
  for (const [k, n] of Object.entries(docOf)) if (k !== "lines" && ov.scalars[k]) one(want(n), resolve(kindOf[k], tv.scalars[k], ov.scalars[k]));
  if (docOf.lines != null) for (const [i, j] of pairs) {
    const r = ov.lines[j];
    one(want(Array.isArray(docOf.lines) ? docOf.lines[i] : docOf.lines), { value: true, doc: r.doc, warn: r.flagged, check: r.quantity.check });
  }
  return rows;
}

/**
 * One sample: the truth against what the reader returned.
 * @returns {Array<{field:string, kind:string, status:"correct"|"wrong"|"missing"|"unsupported", warned:boolean, check:string|null, truth:any, got:any, taxonomy:string|null}>}
 */
export function compareSample(truth, offer, flags = []) {
  const tv = truthView(truth), ov = offerView(offer, flags);
  const td = derived(tv), od = derived(ov);
  const rows = [];
  const context = [...tv.lines.flatMap((l) => [l.quantity.value, l.unitRating.value, l.unitPrice.value, l.lineTotal.value]), ...Object.values(tv.scalars).map((c) => c.value)].filter(isNum);
  const push = (field, kind, t, g, warned = !!g.warn, check = g.check) => {
    const status = judge(kind, t.value, g.value);
    if (!status) return;
    rows.push({ field, kind, status, warned, check, truth: t.value, got: g.value, taxonomy: status === "correct" ? null : classify(field, kind, status, t.value, g.value, context) });
  };
  for (const [id, , kind] of FIELDS) {
    if (kind === "list") {
      const t = tv.payment, g = ov.payment;
      const status = !t.length && !g.length ? null : !t.length ? "unsupported" : !g.length ? "missing" : t.length === g.length && t.every((x, i) => same(x, g[i])) ? "correct" : "wrong";
      if (status) rows.push({ field: id, kind, status, warned: false, check: null, truth: t, got: g, taxonomy: status === "correct" ? null : classify(id, kind, status, null, null, context) });
    } else if (id.startsWith("lines.") || kind === "doc") continue;
    else if (td[id] || od[id]) push(id, kind, td[id] || cell(null), od[id] || cell(null));
    else push(id, kind, tv.scalars[id], resolve(kind, tv.scalars[id], ov.scalars[id]));
  }
  // lines: each truth line is a case for "found"; a matched line is also a case for its quantity, prices, maker and model; an extra line is unsupported
  const m = matchLines(tv.lines, ov.lines);
  for (const [i, j] of m.pairs) {
    const t = tv.lines[i], r = ov.lines[j];
    rows.push({ field: "lines.found", kind: "line", status: "correct", warned: false, check: null, truth: null, got: null, taxonomy: null });
    for (const k of ["quantity", "unitPrice", "lineTotal"]) push("lines." + k, "number", t[k], r[k], r[k].warn || r.flagged, r[k].check);
    // a maker or model has no check of its own: only a flag on its line marks it (the equipment question then asks the person)
    push("lines.maker", "name", cell(t.maker), cell(r.maker), r.flagged, null);
    push("lines.model", "model", cell(t.model), cell(r.model), r.flagged, null);
  }
  for (const i of m.missing) rows.push({ field: "lines.found", kind: "line", status: "missing", warned: false, check: null, truth: null, got: null, taxonomy: "missing_value" });
  for (const j of m.extra) rows.push({ field: "lines.found", kind: "line", status: "unsupported", warned: ov.lines[j].flagged || ov.lines[j].quantity.warn, check: ov.lines[j].quantity.check, truth: null, got: null, taxonomy: "unsupported_value" });
  rows.push(...associationRows(truth, tv, ov, m.pairs));
  return rows;
}

/** Why a value is wrong, in the classes the report counts. */
function classify(field, kind, status, truth, got, context) {
  if (status === "unsupported") return "unsupported_value";
  if (status === "missing") return "missing_value";
  if (field === "currency" || field === "vatIncluded") return "currency_or_vat";
  if (kind === "name" || kind === "model") return "model_or_name";
  if (kind === "number" && isNum(truth) && isNum(got) && truth !== 0 && got !== 0) {
    const r = got / truth;
    if ([10, 100, 1000, 0.1, 0.01, 0.001].some((x) => Math.abs(r - x) <= 1e-6 * x)) return "units_or_number_format";
  }
  if (/count$|quantity$/.test(field)) return "quantity";
  if (kind === "number" && isNum(got) && (context || []).some((c) => same(c, got) && !same(c, truth))) return "table_split";
  return "other";
}

/** True when the review screen shows the value with a mark (a check state it marks, a flag, or two documents disagreeing). */
const marked = (r) => !!r.warned || (!!r.check && UNCHECKED.has(r.check));

/** Everything the report needs from all samples. `samples`: [{ id, format, rows }] with id the anonymous index. */
export function summarize(samples) {
  const fields = FIELDS.map(([id, label]) => ({ id, label, cases: 0, correct: 0, wrong: 0, missing: 0, unsupported: 0, accuracy: null }));
  const byId = Object.fromEntries(fields.map((f) => [f.id, f]));
  const silent = [], taxonomy = Object.fromEntries(TAXONOMY.map((t) => [t, 0]));
  const groups = Object.fromEntries(GROUPS.map((g) => [g, { samples: 0, cases: 0, correct: 0, silent: 0, accuracy: null }]));
  // calibration: is a value shown without a mark right more often than a marked one, and how is each check state borne out
  const shown = { plain: { values: 0, correct: 0, accuracy: null }, marked: { values: 0, correct: 0, accuracy: null } };
  const byCheck = Object.fromEntries(CHECK_STATES.map((c) => [c, { values: 0, correct: 0, accuracy: null }]));
  const missingSeen = { total: 0, marked: 0 };
  let wrongTotal = 0, warnedWrong = 0;
  for (const s of samples) {
    const g = groups[groupOf(s.format)] || groups.text;
    g.samples++;
    for (const r of s.rows) {
      const f = byId[r.field];
      f.cases++; f[r.status]++;
      g.cases++;
      if (r.status === "correct") g.correct++;
      if (r.status !== "missing" && r.kind !== "line" && r.kind !== "list" && r.kind !== "doc") {
        const b = shown[marked(r) ? "marked" : "plain"], c = byCheck[CHECK_STATES.includes(r.check) ? r.check : "none"];
        b.values++; c.values++;
        if (r.status === "correct") { b.correct++; c.correct++; }
      }
      if (r.status === "missing" && r.kind !== "line") { missingSeen.total++; if (r.warned || r.check === "unreadable") missingSeen.marked++; }
      if (r.status === "correct") continue;
      wrongTotal++;
      taxonomy[r.taxonomy || "other"]++;
      if (marked(r)) warnedWrong++;
      else if (r.status !== "missing") { silent.push({ sample: s.id, field: r.field }); g.silent++; }
    }
  }
  for (const f of fields) f.accuracy = f.cases ? f.correct / f.cases : null;
  for (const x of [...Object.values(groups), ...Object.values(shown), ...Object.values(byCheck)]) {
    const n = x.cases != null ? x.cases : x.values;
    x.accuracy = n ? x.correct / n : null;
  }
  const cases = fields.reduce((a, f) => a + f.cases, 0), correct = fields.reduce((a, f) => a + f.correct, 0);
  const sum = (k) => fields.reduce((a, f) => a + f[k], 0);
  return {
    fields, overall: cases ? correct / cases : null, cases, correct, taxonomy, silent, groups,
    calibration: { shown, byCheck, missing: { ...missingSeen, rate: missingSeen.total ? missingSeen.marked / missingSeen.total : null } },
    wrong: sum("wrong"), missing: sum("missing"), unsupported: sum("unsupported"),
    flaggedWrongRate: wrongTotal ? warnedWrong / wrongTotal : null,
    missingRate: cases ? sum("missing") / cases : null, unsupportedRate: cases ? sum("unsupported") / cases : null,
  };
}

/** The sample mix, from truth files. */
export function mixOf(samples) {
  const c = (f) => samples.filter(f).length;
  return {
    total: samples.length, pdf: c((s) => s.format === "pdf"), xlsx: c((s) => s.format === "xlsx"), csv: c((s) => s.format === "csv"),
    photo: c((s) => s.format === "photo"), scan: c((s) => s.format === "scan"), image: c((s) => groupOf(s.format) === "image"), sets: c((s) => s.format === "set"),
    ro: c((s) => s.language === "ro"), ru: c((s) => s.language === "ru"), en: c((s) => s.language === "en"),
    withBattery: c((s) => s.hasBattery === true), withoutBattery: c((s) => s.hasBattery === false), hybrid: c((s) => s.topology === "hybrid"),
  };
}

/** Whether a gate (GATE for the pilot, CLAIM_GATE for any statement of accuracy) is passed, and why not. */
export function evaluateGate(summary, mix, gate = GATE) {
  const reasons = [];
  if (mix.total < gate.minSamples) reasons.push(`${mix.total} proposals (at least ${gate.minSamples} needed)`);
  if (mix.pdf < gate.minPdf) reasons.push(`${mix.pdf} PDFs with text (at least ${gate.minPdf} needed)`);
  if (mix.xlsx < gate.minXlsx) reasons.push(`${mix.xlsx} workbooks (at least ${gate.minXlsx} needed)`);
  if ((mix.image || 0) < gate.minImage) reasons.push(`${mix.image || 0} photos or scans (at least ${gate.minImage} needed)`);
  if (gate.minSets > 0 && (mix.sets || 0) < gate.minSets) reasons.push(`${mix.sets || 0} document sets (at least ${gate.minSets} needed)`);
  for (const f of summary.fields) {
    if (f.cases < gate.minCasesPerField) { if (!SECONDARY.has(f.id)) reasons.push(`${f.id}: ${f.cases} cases (at least ${gate.minCasesPerField} needed)`); }
    else if (f.accuracy < gate.perField) reasons.push(`${f.id}: ${(f.accuracy * 100).toFixed(1)} % (at least ${gate.perField * 100} % needed)`);
  }
  if (summary.overall == null || summary.overall < gate.overall) reasons.push(`overall ${summary.overall == null ? "no cases" : (summary.overall * 100).toFixed(1) + " %"} (at least ${gate.overall * 100} % needed)`);
  if (summary.silent.length > gate.silentErrors) reasons.push(`${summary.silent.length} silent errors (${gate.silentErrors} allowed)`);
  return { passed: reasons.length === 0, reasons };
}

const pct = (x) => (x == null ? "n/a" : (x * 100).toFixed(1) + " %");
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] : null; };
const GROUP_NAME = { text: "Text documents (PDF, Excel, CSV)", image: "Photos and scans", set: "Document sets" };

/**
 * The report: counts and field names only. `gate` is the pilot gate's result, `claim` the accuracy-claim gate's (evaluated with CLAIM_GATE);
 * `impact` is null until the assessment's dependence on each value is measured.
 */
export function renderReport({ date, model, mix, summary, gate, claim = null, runs, impact = null, prices = null }) {
  const L = [];
  const claimResult = claim || { passed: false, reasons: ["the accuracy-claim gate was not evaluated"] };
  L.push("# Proposal reader evaluation", "");
  L.push(`Gate: ${gate.passed ? "PASSED" : "NOT PASSED"}`, "");
  L.push(`Accuracy claim gate: ${claimResult.passed ? "PASSED" : "NOT PASSED"}`, "");
  L.push(`Generated by scripts/eval-offers.mjs on ${date} with model ${model}. This report holds counts and field names only: no text, name, file name or value from any document. Samples are numbered by their order in the folder.`, "");
  L.push("The first gate (the pilot gate) lets the reader run in production, still labelled as not tested on real proposals. It allows no statement of accuracy. Only the accuracy claim gate, on at least 50 proposals, allows one (docs/verify/reader-evaluation.md).", "");
  if (!gate.passed) L.push("Why the pilot gate is not passed:", ...gate.reasons.map((r) => `- ${r}`), "");
  if (!claimResult.passed) L.push("Why no accuracy may be stated yet:", ...claimResult.reasons.map((r) => `- ${r}`), "");
  L.push("## Sample mix", "", "| Proposals | PDF | Excel | CSV | Photo | Scan | Document sets | Romanian | Russian | English | With battery | Without battery | Hybrid |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  L.push(`| ${mix.total} | ${mix.pdf} | ${mix.xlsx} | ${mix.csv} | ${mix.photo || 0} | ${mix.scan || 0} | ${mix.sets || 0} | ${mix.ro} | ${mix.ru} | ${mix.en} | ${mix.withBattery} | ${mix.withoutBattery} | ${mix.hybrid} |`, "");
  L.push("## Critical fields", "", `Overall: ${pct(summary.overall)} of ${summary.cases} cases correct. Pilot gate: at least ${GATE.overall * 100} % overall and ${GATE.perField * 100} % for every field, each with at least ${GATE.minCasesPerField} cases (${CLAIM_GATE.minCasesPerField} for the accuracy claim gate). The secondary fields (${[...SECONDARY].join(", ")}) are held to that only when they have that many cases, because a proposal may never state them or only document sets have them.`, "");
  L.push("| Field | Cases | Correct | Wrong | Missing | Unsupported | Accuracy |", "|---|---|---|---|---|---|---|");
  for (const f of summary.fields) L.push(`| ${f.label} | ${f.cases} | ${f.correct} | ${f.wrong} | ${f.missing} | ${f.unsupported} | ${pct(f.accuracy)} |`);
  L.push("", "## By kind of document", "", "| Kind | Samples | Cases | Accuracy | Silent errors |", "|---|---|---|---|---|");
  for (const g of GROUPS) { const x = summary.groups[g]; L.push(`| ${GROUP_NAME[g]} | ${x.samples} | ${x.cases} | ${pct(x.accuracy)} | ${x.silent} |`); }
  L.push("", "## Silent errors", "", "A silent error is a wrong or unsupported value that carries no warning on the review screen: its quote was found with the value in it and nothing flagged it. Both gates allow none.", "");
  if (!summary.silent.length) L.push("None.", "");
  else { L.push("| Sample | Field |", "|---|---|", ...summary.silent.map((s) => `| ${s.sample} | ${s.field} |`), ""); }
  L.push(`Wrong values that were flagged on the review screen: ${pct(summary.flaggedWrongRate)}. Missing: ${pct(summary.missingRate)} of cases. Unsupported: ${pct(summary.unsupportedRate)} of cases.`, "");
  const cal = summary.calibration;
  L.push("## How sure the screen was, against what was true", "", "Every value the reader returned, by how the review screen shows it. A value shown without a mark should be right more often than a marked one; if it is not, the marks do not mean what they say.", "");
  L.push("| Shown | Values | Correct | Accuracy |", "|---|---|---|---|");
  L.push(`| Without a mark | ${cal.shown.plain.values} | ${cal.shown.plain.correct} | ${pct(cal.shown.plain.accuracy)} |`, `| Marked (to check, flagged, or documents disagree) | ${cal.shown.marked.values} | ${cal.shown.marked.correct} | ${pct(cal.shown.marked.accuracy)} |`, "");
  L.push("| Check state | Values | Correct | Accuracy |", "|---|---|---|---|", ...CHECK_STATES.map((c) => `| ${c} | ${cal.byCheck[c].values} | ${cal.byCheck[c].correct} | ${pct(cal.byCheck[c].accuracy)} |`), "");
  L.push(`Values the document states but the reader did not give: ${cal.missing.total}. The screen showed ${cal.missing.marked} of them as unreadable or flagged (${pct(cal.missing.rate)}); the rest as not in the offer, an empty box the person fills in.`, "");
  L.push("## Error taxonomy", "", "| Kind | Count |", "|---|---|", ...TAXONOMY.map((t) => `| ${t} | ${summary.taxonomy[t]} |`), "");
  L.push("## Impact on the assessment", "");
  if (!impact) L.push("Not measured yet. When it is, this table lists, for every wrong value, which checks change status or outcome.", "");
  else { L.push("| Check | Wrong values that changed its status | that changed its outcome |", "|---|---|---|", ...impact.map((r) => `| ${r.check} | ${r.status} | ${r.outcome} |`), ""); }
  L.push("## Run", "");
  const ok = runs.filter((r) => r.ok), failed = runs.length - ok.length;
  L.push(`Proposals read: ${ok.length} of ${runs.length}${failed ? ` (${failed} failed to read: their fields count as missing)` : ""}.`);
  L.push(`Time per proposal: median ${median(ok.map((r) => r.ms)) ?? "n/a"} ms, 95th percentile ${p95(ok.map((r) => r.ms)) ?? "n/a"} ms.`);
  const tin = ok.reduce((a, r) => a + (r.tokensIn || 0), 0), tout = ok.reduce((a, r) => a + (r.tokensOut || 0), 0);
  L.push(`Tokens: ${tin} in, ${tout} out in total.`);
  if (prices && ok.length) L.push(`Cost per proposal at the prices given (${prices.in} and ${prices.out} per million tokens in and out): ${(((tin * prices.in + tout * prices.out) / 1e6) / ok.length).toFixed(4)}.`);
  else L.push("Cost per proposal: not computed (no prices were given; pass --price-in and --price-out per million tokens).");
  L.push("");
  return L.join("\n");
}

/** Problems in a truth file against the format in eval/truth.template.json. */
export function checkTruth(t) {
  const problems = [];
  if (!t || typeof t !== "object") return ["not an object"];
  if (!FORMATS.includes(t.format)) problems.push(`format must be one of ${FORMATS.join(", ")}`);
  if (!["ro", "ru", "en"].includes(t.language)) problems.push("language must be ro, ru or en");
  if (typeof t.hasBattery !== "boolean") problems.push("hasBattery must be true or false");
  if (!["on_grid", "hybrid", "off_grid", "unknown"].includes(t.topology)) problems.push("topology is not one of on_grid, hybrid, off_grid, unknown");
  for (const [id, , kind] of FIELDS) {
    if (!isScalar(id, kind)) continue;
    const v = at(t, id);
    if (v === undefined) problems.push(`${id} is missing (use null when the document does not state it)`);
    else if (v !== null && kind === "number" && !isNum(v)) problems.push(`${id} must be a number or null`);
    else if (v !== null && kind === "bool" && typeof v !== "boolean") problems.push(`${id} must be true, false or null`);
    else if (v !== null && (kind === "text" || kind === "name") && typeof v !== "string") problems.push(`${id} must be text or null`);
  }
  if (!Array.isArray(t.lines)) problems.push("lines must be a list");
  else t.lines.forEach((l, i) => {
    if (!l || typeof l !== "object") { problems.push(`lines[${i}] must be an object`); return; }
    if (!LINE_CATEGORIES.includes(l.category)) problems.push(`lines[${i}].category is not a known category`);
    for (const k of ["quantity", "unitRating", "unitPrice", "lineTotal"]) {
      if (l[k] === undefined) problems.push(`lines[${i}].${k} is missing (use null when the line does not state it)`);
      else if (l[k] !== null && !isNum(l[k])) problems.push(`lines[${i}].${k} must be a number or null`);
    }
    for (const k of ["maker", "model"]) {
      if (l[k] === undefined) problems.push(`lines[${i}].${k} is missing (use null when the line does not name it)`);
      else if (l[k] !== null && typeof l[k] !== "string") problems.push(`lines[${i}].${k} must be text or null`);
    }
  });
  if (!Array.isArray(t.terms && t.terms.payment)) problems.push("terms.payment must be a list (empty when no schedule is stated)");
  problems.push(...documentProblems(t));
  return problems;
}

/**
 * The documents of a sample that is not one text file: a photo or a scan is one document of page images; a set is 2 to 6 documents, each
 * one PDF, workbook or CSV, or page images. The first document of a set is the main offer. `docOf` (sets only) says which document states
 * which value.
 */
function documentProblems(t) {
  const problems = [];
  const group = groupOf(t.format);
  if (group === "text") {
    if (t.documents !== undefined) problems.push("documents is only for photo, scan and set samples");
    if (t.docOf !== undefined) problems.push("docOf is only for set samples");
    return problems;
  }
  const docs = t.documents;
  const [lo, hi] = group === "image" ? [1, 1] : [2, 6];
  if (!Array.isArray(docs) || docs.length < lo || docs.length > hi) {
    problems.push(group === "image" ? "documents must list exactly one document (its page images)" : "documents must list 2 to 6 documents");
    return problems;
  }
  docs.forEach((d, i) => {
    const files = d && Array.isArray(d.files) ? d.files : null;
    if (!files || !files.length || files.some((f) => typeof f !== "string" || !f || /[\\/]|^\.\.?$/.test(f))) { problems.push(`documents[${i}].files must list file names in the sample folder`); return; }
    const images = files.every((f) => IMAGE_FILE.test(f)), text = files.length === 1 && TEXT_FILE.test(files[0]);
    if (group === "image" && !images) problems.push(`documents[${i}].files must be page images (JPEG, PNG or WebP)`);
    else if (!images && !text) problems.push(`documents[${i}].files must be one PDF, Excel or CSV file, or page images`);
  });
  if (t.format !== "set") { if (t.docOf !== undefined) problems.push("docOf is only for set samples"); return problems; }
  if (!t.docOf || typeof t.docOf !== "object" || Array.isArray(t.docOf)) { problems.push("docOf must say which document states which value"); return problems; }
  const n = docs.length, okDoc = (x) => Number.isInteger(x) && x >= 1 && x <= n;
  for (const [k, v] of Object.entries(t.docOf)) {
    if (k === "lines") {
      const lines = Array.isArray(t.lines) ? t.lines.length : 0;
      if (!(okDoc(v) || (Array.isArray(v) && v.length === lines && v.every(okDoc)))) problems.push(`docOf.lines must be a document number from 1 to ${n}, or one per line`);
    } else if (!FIELDS.some(([id, , kind]) => id === k && isScalar(id, kind))) problems.push(`docOf.${k} is not a field that can be placed in a document`);
    else if (!okDoc(v)) problems.push(`docOf.${k} must be a document number from 1 to ${n}`);
  }
  return problems;
}
