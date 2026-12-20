// lib/findingFields.js: what each check found and what it expected, read from the record it already returns.
//
// The checks (lib/assess*.js) keep their own results; this table names, check by check, which figure is the offer's (observed) and which is
// VoltMira's figure or the reference limit (expected), and how the check was done (method). confidence, severity and review then come from the
// written rules in engine/evidence.js (withFindingFields), never from here. A check that compares no single figure gets null for both, and
// says so; nothing is invented to fill the pair.
//
// Pure; no I/O.
import { withFindingFields } from "@voltmira/engine/evidence";
import { SIZING_LIMITS } from "./assessEnergy.js";

export const FINDINGS_VERSION = "2026-12-13.1";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
/** A figure, or null when it holds no number. */
const fig = (from, unit, f) => {
  const out = { from, unit: unit || "" };
  if (isNum(f.value)) out.value = f.value;
  if (Array.isArray(f.range) && f.range.length === 2 && f.range.some(isNum)) out.range = f.range.map((x) => (isNum(x) ? x : null));
  if (isNum(f.max)) out.max = f.max;
  if (isNum(f.min)) out.min = f.min;
  return Object.keys(out).length > 2 ? out : null;
};
const offer = (unit, f) => fig("offer", unit, f);
const ours = (unit, f) => fig("voltmira", unit, f);
const rule = (unit, f) => fig("rule", unit, f);
const range = (x) => (x && typeof x === "object" && !Array.isArray(x) ? [x.best ?? null, x.worst ?? null] : isNum(x) ? [x, x] : null);

/** Where an observed value came from when the person typed it: the record's own inputs say. */
const typedFrom = (rec, name) => {
  const i = (rec.inputs || []).find((x) => x && x.name === name);
  return i && i.grade === "user_entered" ? "you" : "offer";
};

/** Check id (or prefix ending in ".") -> { method, pair(record) -> { observed, expected } }. */
const TABLE = {
  "doc.arith.lines": { method: "recalculated", pair: (r, x) => ({ observed: offer("lines", { value: x.consistent }), expected: rule("lines", { value: x.checked }) }) },
  "doc.arith.total": {
    method: "recalculated",
    pair: (r, x) => ({ observed: offer(x.unit, { value: x.statedTotal }), expected: ours(x.unit, { value: Array.isArray(x.values) ? x.values[0] : r.code === "arith_total_ok_vat" ? x.statedTotal : x.linesTotal }) }),
  },
  "doc.arith.dc": { method: "recalculated", pair: (r, x) => ({ observed: offer(x.unit, { value: x.statedValue }), expected: ours(x.unit, { value: x.linesValue }) }) },
  "doc.arith.ac": { method: "recalculated", pair: (r, x) => ({ observed: offer(x.unit, { value: x.statedValue }), expected: ours(x.unit, { value: x.linesValue }) }) },
  "doc.arith.battery": { method: "recalculated", pair: (r, x) => ({ observed: offer("kWh", { value: x.nominalKwh ?? x.usableKwh }), expected: ours("kWh", { value: x.linesKwh }) }) },
  "evidence.scope": {
    method: "read",
    pair: (r, x) => {
      const all = [x.included, x.excluded, x.notStated].every(Array.isArray) ? x.included.length + x.excluded.length + x.notStated.length : null;
      return { observed: offer("items", { value: Array.isArray(x.notStated) && all != null ? all - x.notStated.length : null }), expected: rule("items", { value: all }) };
    },
  },
  "evidence.equipment": {
    method: "read",
    pair: (r, x) => ({ observed: offer("lines", { value: Array.isArray(x.lines) && Array.isArray(x.unnamed) ? x.lines.length - x.unnamed.length : null }), expected: rule("lines", { value: Array.isArray(x.lines) ? x.lines.length : null }) }),
  },
  "evidence.terms": { method: "read", pair: (r, x) => ({ observed: offer("%", { value: x.paymentSumPct }), expected: x.paymentSumPct != null ? rule("%", { value: 100 }) : null }) },
  "evidence.installer": { method: "public_register" },
  // the parts with a maker's datasheet behind them (VoltMira's register or one you added), against the parts the offer has
  "evidence.documentation": {
    method: "read",
    pair: (r, x) => ({ observed: ours("parts", { value: Array.isArray(x.parts) && Array.isArray(x.without) ? x.parts.length - x.without.length : null }), expected: rule("parts", { value: Array.isArray(x.parts) ? x.parts.length : null }) }),
  },
  // Always incomplete today: the price is never judged, and nothing yet says whether the battery and the inverter work together.
  "price.reference": { method: "not_checked" },
  // incomplete unless the register holds the battery maker's own list of inverters; then that list was read
  "tech.battery_link": { method: "read" },
  "tech.ac": { method: "recalculated", pair: (r, x) => ({ observed: ours("A", { value: x.computedA }), expected: x.makerMaxA != null ? fig("datasheet", "A", { max: x.makerMaxA }) : null }) },
  "tech.protection": { method: "read", pair: (r, x) => ({ observed: offer("items", { value: Array.isArray(x.included) ? x.included.length : null }), expected: rule("items", { value: 3 }) }) },
  "tech.mppt_count": { method: "compared_limit", pair: (r, x) => ({ observed: offer("inputs", { value: x.used }), expected: fig("datasheet", "inputs", { max: x.count }) }) },
  "tech.string.search": { method: "modelled", pair: (r, x) => ({ observed: offer("panels", { value: x.panels }), expected: null }) },
  "terms.advance": { method: "read", pair: (r, x) => ({ observed: offer("%", { value: x.firstPct }), expected: rule("%", { max: x.thresholdPct }) }) },
  "terms.validity": { method: "read", pair: (r, x) => ({ observed: offer("days", { value: x.days }), expected: rule("days", { min: x.thresholdDays }) }) },
  "outage.behaviour": { method: "read" },
  "energy.production": { method: "compared_public_data", pair: (r, x) => ({ observed: offer(x.unit, { value: x.claimedKwh }), expected: ours(x.unit, { value: x.expectedKwh, range: x.range }) }) },
  "energy.sizing": { method: "compared_public_data", pair: (r, x) => ({ observed: ours("%", { value: x.coveragePct }), expected: rule("%", { range: [Math.round(SIZING_LIMITS.small * 100), Math.round(SIZING_LIMITS.over * 100)] }) }) },
  "energy.dcac": { method: "recalculated", pair: (r, x) => ({ observed: ours("", { value: x.ratio }), expected: rule("", { range: x.range }) }) },
  "energy.clipping": { method: "modelled", pair: (r, x) => ({ observed: ours("%", { value: x.lossPct }), expected: rule("%", { max: 5 }) }) },
  "fin.register": { method: "public_register" },
  "fin.flows": { method: "modelled" },
  "fin.value": { method: "modelled" },
  "fin.payback": { method: "modelled", pair: (r, x) => ({ observed: offer("years", { value: x.claimedYears }), expected: ours("years", { range: x.range }) }) },
  "fin.claim": { method: "modelled", pair: (r, x) => ({ observed: offer(x.unit, { value: x.claimedSavings }), expected: ours(x.unit, { value: x.central, range: x.valueRange }) }) },
  "fin.ceiling": { method: "compared_limit", pair: (r, x) => ({ observed: offer(x.unit, { value: x.claimedSavings }), expected: ours(x.unit, { max: x.ceilingValue }) }) },
  "fin.stated_tariff": { method: "compared_public_data", pair: (r, x) => ({ observed: offer(x.unit, { value: x.statedPerKwh }), expected: ours(x.unit, { value: x.referencePerKwh, max: x.ceilingPerKwh }) }) },
  "fin.stated_selfshare": { method: "modelled", pair: (r, x) => ({ observed: offer("%", { value: x.statedPct }), expected: ours("%", { range: x.scenarioPct }) }) },
  "fin.battery": { method: "modelled", pair: (r, x) => ({ observed: ours("years", { range: range(x.simplePaybackYears) }), expected: offer("years", { max: x.warrantyYears }) }) },
  "tech.string": { method: "not_checked" },
  "tech.string.layout_count": { method: "recalculated", pair: (r, x) => ({ observed: fig(typedFrom(r, "layout.modulesPerString"), "panels", { value: x.layoutModules }), expected: offer("panels", { value: x.offeredPanels }) }) },
  "tech.string.voc_cold": { method: "compared_limit", pair: (r, x) => ({ observed: x.atDesign ? ours("V", { value: x.atDesign.volts }) : null, expected: rule("V", { max: x.limitV }) }) },
  "tech.string.vmp_hot": { method: "compared_limit", pair: (r, x) => ({ observed: x.atDesign ? ours("V", { value: x.atDesign.volts }) : null, expected: rule("V", { min: x.limitV }) }) },
  "tech.string.vmp_cold": { method: "compared_limit", pair: (r, x) => ({ observed: x.atDesign ? ours("V", { value: x.atDesign.volts }) : null, expected: rule("V", { max: x.limitV }) }) },
  "tech.string.isc": { method: "compared_limit", pair: (r, x) => ({ observed: ours("A", { value: x.totalA }), expected: rule("A", { max: x.limitA }) }) },
  "tech.string.imp": { method: "compared_limit", pair: (r, x) => ({ observed: ours("A", { value: x.totalA }), expected: rule("A", { max: x.limitA }) }) },
  "tech.string.dc_power": { method: "compared_limit", pair: (r, x) => ({ observed: ours("kW", { value: x.arrayKw }), expected: rule("kW", { max: x.limitKw }) }) },
};

/** The ids the table knows; a test makes sure every check the assessment can return is in it. */
export const KNOWN_CHECKS = Object.keys(TABLE);

/** One record with its finding fields. An incomplete record compared nothing: no pair, method not_checked. */
export function addFindingFields(rec) {
  const entry = TABLE[rec.id];
  if (rec.status === "incomplete" || !entry) return withFindingFields(rec, { method: rec.status === "incomplete" ? "not_checked" : undefined });
  const pair = entry.pair ? entry.pair(rec, rec.result || {}) : { observed: null, expected: null };
  return withFindingFields(rec, { observed: pair.observed || null, expected: pair.expected || null, method: entry.method });
}

export const addFindingFieldsAll = (records) => (records || []).map(addFindingFields);
