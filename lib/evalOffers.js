// lib/evalOffers.js — the arithmetic of the proposal reader's evaluation (scripts/eval-offers.mjs): how an extracted offer is compared
// with a hand-labelled truth file, what counts as a silent error, how wrong values are classed, the gate, and the report.
//
// Pure and tested. The script does the file reading and the model call. The report holds counts and field names only, never text,
// names, filenames or values from a document: sample numbers are anonymous indexes.
//
// Truth files are plain (no sources): a number or text where the document states it, null where it does not. A value the reader
// returns where the truth is null is an unsupported value (made up or taken from the wrong place), which counts as an error.

export const GATE = { minSamples: 8, minPdf: 4, minXlsx: 2, overall: 0.95, perField: 0.9, minCasesPerField: 3, silentErrors: 0 };

/** The critical fields: what an assessment would stand on. [id, label, kind] */
export const FIELDS = [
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
];
export const FIELD_IDS = FIELDS.map((f) => f[0]);
/** Fields a proposal may never state (or that the lines already cover): reported, and held to the accuracy bar only when they have enough cases. */
export const SECONDARY = new Set(["stated.acKw", "stated.batteryKwhUsable", "terms.warrantyPanelPerformanceYears", "terms.warrantyBatteryYears"]);

export const TAXONOMY = ["units_or_number_format", "table_split", "quantity", "currency_or_vat", "unsupported_value", "missing_value", "other"];

const UNCHECKED = new Set(["unverified", "quote_only", "scan"]);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const num = (v) => (isNum(v) ? v : null);
const same = (a, b) => isNum(a) && isNum(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a));
const at = (o, path) => path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);

const toWp = (v, u) => (v == null ? null : u === "Wp" || u === "W" ? v : u === "kW" || u === "kWp" ? v * 1000 : null);
const toKw = (v, u) => (v == null ? null : u === "kW" || u === "kWp" ? v : u === "Wp" || u === "W" ? v / 1000 : null);
const toKwh = (v, u) => (v == null ? null : u === "kWh" ? v : null);

/** A value with the evidence the review screen would show beside it. `warn` is true when the screen would mark it. */
const cell = (value, check = null, warn = false) => ({ value, check, warn });

/** One side of a comparison as scalars, lines and payments, whether it came from a truth file (plain) or from the reader (Fields). */
function view(src, { reading, flags = [] }) {
  const get = (path) => {
    const x = at(src, path);
    if (!reading) return cell(x === undefined ? null : x);
    const f = x && typeof x === "object" ? x : { value: x };
    const warn = UNCHECKED.has(f.source && f.source.check) || flags.some((fl) => fl.field && fl.field === path.split(".").pop());
    return cell(f.value === undefined ? null : f.value, f.source ? f.source.check : null, warn);
  };
  const scalars = {};
  for (const [id, , kind] of FIELDS) if (kind !== "list" && kind !== "line" && !/^(panels|inverters|batteries|lines)\./.test(id)) scalars[id] = get(id);

  const lines = (Array.isArray(src && src.lines) ? src.lines : []).map((l, i) => {
    const fv = (k) => {
      const x = l[k];
      if (!reading) return cell(x === undefined ? null : x);
      const f = x && typeof x === "object" ? x : { value: x };
      return cell(f.value === undefined ? null : f.value, f.source ? f.source.check : null, UNCHECKED.has(f.source && f.source.check));
    };
    const id = reading ? l.id : "L" + (i + 1);
    const flagged = reading && flags.some((fl) => fl.line === id);
    return {
      id, flagged, category: l.category || "other", owned: !!l.owned, ratingUnit: l.ratingUnit || "none",
      quantity: fv("quantity"), unitRating: fv("unitRating"), unitPrice: fv("unitPrice"), lineTotal: fv("lineTotal"),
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

/** The status of one comparison. */
function judge(kind, truth, got) {
  if (truth == null && got == null) return null; // nothing stated, nothing returned: not a case
  if (truth == null) return "unsupported";
  if (got == null) return "missing";
  if (kind === "number") return same(truth, got) ? "correct" : "wrong";
  if (kind === "bool") return truth === got ? "correct" : "wrong";
  if (kind === "text") return String(truth).toUpperCase() === String(got).toUpperCase() ? "correct" : "wrong";
  return "wrong";
}

/** Lines matched one to one: same category and at least one other value equal; the best match first. */
export function matchLines(tl, rl) {
  const used = new Set(), pairs = [];
  const cand = [];
  for (const [i, t] of tl.entries()) for (const [j, r] of rl.entries()) {
    if (t.category !== r.category) continue;
    const s = [same(t.quantity.value, r.quantity.value), same(t.unitPrice.value, r.unitPrice.value), same(t.lineTotal.value, r.lineTotal.value), same(toWp(t.unitRating.value, t.ratingUnit) ?? toKwh(t.unitRating.value, t.ratingUnit), toWp(r.unitRating.value, r.ratingUnit) ?? toKwh(r.unitRating.value, r.ratingUnit))].filter(Boolean).length;
    if (s >= 2 || (s >= 1 && (tl.filter((x) => x.category === t.category).length === 1 || rl.filter((x) => x.category === r.category).length === 1))) cand.push({ i, j, s });
  }
  cand.sort((a, b) => b.s - a.s || a.i - b.i);
  const ti = new Set();
  for (const c of cand) if (!ti.has(c.i) && !used.has(c.j)) { ti.add(c.i); used.add(c.j); pairs.push([c.i, c.j]); }
  return { pairs, missing: tl.map((_, i) => i).filter((i) => !ti.has(i)), extra: rl.map((_, j) => j).filter((j) => !used.has(j)) };
}

/**
 * One sample: the truth against what the reader returned.
 * @returns {Array<{field:string, kind:string, status:"correct"|"wrong"|"missing"|"unsupported", warned:boolean, check:string|null, truth:any, got:any, taxonomy:string|null}>}
 */
export function compareSample(truth, offer, flags = []) {
  const tv = truthView(truth), ov = offerView(offer, flags);
  const td = derived(tv), od = derived(ov);
  const rows = [];
  const push = (field, kind, t, g, truthContext) => {
    const status = judge(kind, t.value, g.value);
    if (!status) return;
    rows.push({ field, kind, status, warned: !!g.warn, check: g.check, truth: t.value, got: g.value, taxonomy: status === "correct" ? null : classify(field, kind, status, t.value, g.value, truthContext) });
  };
  const context = [...tv.lines.flatMap((l) => [l.quantity.value, l.unitRating.value, l.unitPrice.value, l.lineTotal.value]), ...Object.values(tv.scalars).map((c) => c.value)].filter(isNum);
  for (const [id, , kind] of FIELDS) {
    if (kind === "list") {
      const t = tv.payment, g = ov.payment;
      const status = !t.length && !g.length ? null : !t.length ? "unsupported" : !g.length ? "missing" : t.length === g.length && t.every((x, i) => same(x, g[i])) ? "correct" : "wrong";
      if (status) rows.push({ field: id, kind, status, warned: false, check: null, truth: t, got: g, taxonomy: status === "correct" ? null : classify(id, kind, status, null, null, context) });
    } else if (id.startsWith("lines.")) continue;
    else if (td[id] || od[id]) push(id, kind, td[id] || cell(null), od[id] || cell(null), context);
    else push(id, kind, tv.scalars[id], ov.scalars[id], context);
  }
  // lines: each truth line is a case for "found"; a matched line is also a case for its quantity and unit price; an extra line is unsupported
  const m = matchLines(tv.lines, ov.lines);
  for (const [i, j] of m.pairs) {
    const t = tv.lines[i], r = ov.lines[j];
    rows.push({ field: "lines.found", kind: "line", status: "correct", warned: false, check: null, truth: null, got: null, taxonomy: null });
    for (const k of ["quantity", "unitPrice"]) {
      const status = judge("number", t[k].value, r[k].value);
      if (status) rows.push({ field: "lines." + k, kind: "number", status, warned: r[k].warn || r.flagged, check: r[k].check, truth: t[k].value, got: r[k].value, taxonomy: status === "correct" ? null : classify("lines." + k, "number", status, t[k].value, r[k].value, context) });
    }
  }
  for (const i of m.missing) rows.push({ field: "lines.found", kind: "line", status: "missing", warned: false, check: null, truth: null, got: null, taxonomy: "missing_value" });
  for (const j of m.extra) rows.push({ field: "lines.found", kind: "line", status: "unsupported", warned: ov.lines[j].flagged || ov.lines[j].quantity.warn, check: ov.lines[j].quantity.check, truth: null, got: null, taxonomy: "unsupported_value" });
  return rows;
}

/** Why a value is wrong, in the classes the report counts. */
function classify(field, kind, status, truth, got, context) {
  if (status === "unsupported") return "unsupported_value";
  if (status === "missing") return "missing_value";
  if (field === "currency" || field === "vatIncluded") return "currency_or_vat";
  if (kind === "number" && isNum(truth) && isNum(got) && truth !== 0 && got !== 0) {
    const r = got / truth;
    if ([10, 100, 1000, 0.1, 0.01, 0.001].some((x) => Math.abs(r - x) <= 1e-6 * x)) return "units_or_number_format";
  }
  if (/count$|quantity$/.test(field)) return "quantity";
  if (kind === "number" && isNum(got) && (context || []).some((c) => same(c, got) && !same(c, truth))) return "table_split";
  return "other";
}

/** Everything the report needs from all samples. `samples`: [{ id, format, rows }] with id the anonymous index. */
export function summarize(samples) {
  const fields = FIELDS.map(([id, label]) => ({ id, label, cases: 0, correct: 0, wrong: 0, missing: 0, unsupported: 0, accuracy: null }));
  const byId = Object.fromEntries(fields.map((f) => [f.id, f]));
  const silent = [], taxonomy = Object.fromEntries(TAXONOMY.map((t) => [t, 0]));
  let wrongTotal = 0, warnedWrong = 0;
  for (const s of samples) for (const r of s.rows) {
    const f = byId[r.field];
    f.cases++; f[r.status]++;
    if (r.status === "correct") continue;
    wrongTotal++;
    taxonomy[r.taxonomy || "other"]++;
    if (r.warned || (r.check && UNCHECKED.has(r.check))) warnedWrong++;
    else if (r.status !== "missing") silent.push({ sample: s.id, field: r.field });
  }
  for (const f of fields) f.accuracy = f.cases ? f.correct / f.cases : null;
  const cases = fields.reduce((a, f) => a + f.cases, 0), correct = fields.reduce((a, f) => a + f.correct, 0);
  const sum = (k) => fields.reduce((a, f) => a + f[k], 0);
  return {
    fields, overall: cases ? correct / cases : null, cases, correct, taxonomy, silent,
    wrong: sum("wrong"), missing: sum("missing"), unsupported: sum("unsupported"),
    flaggedWrongRate: wrongTotal ? warnedWrong / wrongTotal : null,
    missingRate: cases ? sum("missing") / cases : null, unsupportedRate: cases ? sum("unsupported") / cases : null,
  };
}

/** The sample mix, from truth files and file names. */
export function mixOf(samples) {
  const c = (f) => samples.filter(f).length;
  return {
    total: samples.length, pdf: c((s) => s.format === "pdf"), xlsx: c((s) => s.format === "xlsx"), csv: c((s) => s.format === "csv"),
    ro: c((s) => s.language === "ro"), ru: c((s) => s.language === "ru"), en: c((s) => s.language === "en"),
    withBattery: c((s) => s.hasBattery === true), withoutBattery: c((s) => s.hasBattery === false), hybrid: c((s) => s.topology === "hybrid"),
  };
}

export function evaluateGate(summary, mix) {
  const reasons = [];
  if (mix.total < GATE.minSamples) reasons.push(`${mix.total} proposals (at least ${GATE.minSamples} needed)`);
  if (mix.pdf < GATE.minPdf) reasons.push(`${mix.pdf} PDFs with text (at least ${GATE.minPdf} needed)`);
  if (mix.xlsx < GATE.minXlsx) reasons.push(`${mix.xlsx} workbooks (at least ${GATE.minXlsx} needed)`);
  for (const f of summary.fields) {
    if (f.cases < GATE.minCasesPerField) { if (!SECONDARY.has(f.id)) reasons.push(`${f.id}: ${f.cases} cases (at least ${GATE.minCasesPerField} needed)`); }
    else if (f.accuracy < GATE.perField) reasons.push(`${f.id}: ${(f.accuracy * 100).toFixed(1)} % (at least ${GATE.perField * 100} % needed)`);
  }
  if (summary.overall == null || summary.overall < GATE.overall) reasons.push(`overall ${summary.overall == null ? "no cases" : (summary.overall * 100).toFixed(1) + " %"} (at least ${GATE.overall * 100} % needed)`);
  if (summary.silent.length > GATE.silentErrors) reasons.push(`${summary.silent.length} silent errors (${GATE.silentErrors} allowed)`);
  return { passed: reasons.length === 0, reasons };
}

const pct = (x) => (x == null ? "n/a" : (x * 100).toFixed(1) + " %");
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] : null; };

/** The report: counts and field names only. `impact` is null until the assessment exists. */
export function renderReport({ date, model, mix, summary, gate, runs, impact = null, prices = null }) {
  const L = [];
  L.push("# Proposal reader evaluation", "");
  L.push(`Gate: ${gate.passed ? "PASSED" : "NOT PASSED"}`, "");
  L.push(`Generated by scripts/eval-offers.mjs on ${date} with model ${model}. This report holds counts and field names only: no text, name, file name or value from any document. Samples are numbered by their order in the folder.`, "");
  if (!gate.passed) { L.push("Why the gate is not passed:", ...gate.reasons.map((r) => `- ${r}`), ""); }
  L.push("## Sample mix", "", "| Proposals | PDF | Excel | CSV | Romanian | Russian | English | With battery | Without battery | Hybrid |", "|---|---|---|---|---|---|---|---|---|---|");
  L.push(`| ${mix.total} | ${mix.pdf} | ${mix.xlsx} | ${mix.csv} | ${mix.ro} | ${mix.ru} | ${mix.en} | ${mix.withBattery} | ${mix.withoutBattery} | ${mix.hybrid} |`, "");
  L.push("## Critical fields", "", `Overall: ${pct(summary.overall)} of ${summary.cases} cases correct. Gate: at least ${GATE.overall * 100} % overall and ${GATE.perField * 100} % for every field, each with at least ${GATE.minCasesPerField} cases. Four secondary fields (${[...SECONDARY].join(", ")}) are held to that only when they have that many cases, because a proposal may never state them.`, "");
  L.push("| Field | Cases | Correct | Wrong | Missing | Unsupported | Accuracy |", "|---|---|---|---|---|---|---|");
  for (const f of summary.fields) L.push(`| ${f.label} | ${f.cases} | ${f.correct} | ${f.wrong} | ${f.missing} | ${f.unsupported} | ${pct(f.accuracy)} |`);
  L.push("", "## Silent errors", "", "A silent error is a wrong or unsupported value that carries no warning on the review screen: its quote was found with the value in it and nothing flagged it. The gate allows none.", "");
  if (!summary.silent.length) L.push("None.", "");
  else { L.push("| Sample | Field |", "|---|---|", ...summary.silent.map((s) => `| ${s.sample} | ${s.field} |`), ""); }
  L.push(`Wrong values that were flagged on the review screen: ${pct(summary.flaggedWrongRate)}. Missing: ${pct(summary.missingRate)} of cases. Unsupported: ${pct(summary.unsupportedRate)} of cases.`, "");
  L.push("## Error taxonomy", "", "| Kind | Count |", "|---|---|", ...TAXONOMY.map((t) => `| ${t} | ${summary.taxonomy[t]} |`), "");
  L.push("## Impact on the assessment", "");
  if (!impact) L.push("Not measured: the independent assessment does not exist yet. When it does, this table lists, for every wrong value, which checks change status or outcome.", "");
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
  if (!["pdf", "xlsx", "csv"].includes(t.format)) problems.push("format must be pdf, xlsx or csv");
  if (!["ro", "ru", "en"].includes(t.language)) problems.push("language must be ro, ru or en");
  if (typeof t.hasBattery !== "boolean") problems.push("hasBattery must be true or false");
  if (!["on_grid", "hybrid", "off_grid", "unknown"].includes(t.topology)) problems.push("topology is not one of on_grid, hybrid, off_grid, unknown");
  for (const [id, , kind] of FIELDS) {
    if (kind === "list" || kind === "line" || /^(panels|inverters|batteries|lines)\./.test(id)) continue;
    const v = at(t, id);
    if (v === undefined) problems.push(`${id} is missing (use null when the document does not state it)`);
    else if (v !== null && kind === "number" && !isNum(v)) problems.push(`${id} must be a number or null`);
    else if (v !== null && kind === "bool" && typeof v !== "boolean") problems.push(`${id} must be true, false or null`);
    else if (v !== null && kind === "text" && typeof v !== "string") problems.push(`${id} must be text or null`);
  }
  if (!Array.isArray(t.lines)) problems.push("lines must be a list");
  else t.lines.forEach((l, i) => {
    if (!["panel", "inverter", "battery", "mounting", "cabling", "protection", "monitoring", "installation", "permit", "other"].includes(l.category)) problems.push(`lines[${i}].category is not a known category`);
    for (const k of ["quantity", "unitPrice"]) if (l[k] !== null && !isNum(l[k])) problems.push(`lines[${i}].${k} must be a number or null`);
  });
  if (!Array.isArray(t.terms && t.terms.payment)) problems.push("terms.payment must be a list (empty when no schedule is stated)");
  return problems;
}
