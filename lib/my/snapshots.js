// lib/my/snapshots.js: turning an attested result of Discover or Verify into the row a person saves, and back into what the page shows.
//
// The saved row keeps language-independent DATA only (codes, numbers, versions, sources), never prose: the words come from the dictionaries
// of whoever reads it, in their language, at the time they read it. Nothing is recomputed on the way in or out: what the engine said is what is
// stored (the signature, lib/my/attest.js, guarantees it), and the row is immutable in the database.
import { canonical } from "./attest.js";

export const SCHEMA_VERSION = 1;
export const MAX_ROW_BYTES = 590_000;

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const RANK = { problem: 4, attention: 3, ok: 2, incomplete: 1, none: 0 };
const worstOf = (states) => states.reduce((a, b) => ((RANK[b] ?? 0) > (RANK[a] ?? 0) ? b : a), "none");
const short = (s, n) => (typeof s === "string" ? s.slice(0, n) : null);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** "econ 2026-11-05.1; asOf 2026-11-06": the versions of the method, as a short line (the full set is in the attestation's method object). */
export function methodVersion(method) {
  if (!isObj(method)) return "unknown";
  return Object.entries(method).filter(([, v]) => v != null && typeof v !== "object").map(([k, v]) => `${k} ${v}`).join("; ").slice(0, 200) || "unknown";
}

/** Distinct items, in order of first appearance, keyed by their canonical text. */
function distinct(items) {
  const seen = new Set(), out = [];
  for (const it of items) {
    if (!isObj(it)) continue;
    const k = canonical(it);
    if (!seen.has(k)) { seen.add(k); out.push(it); }
  }
  return out;
}

function discoverParts(est) {
  const ev = isObj(est.evidence) ? est.evidence : {};
  const assumptions = [];
  if (isObj(ev.selfUse)) assumptions.push({ code: "self_use", params: ev.selfUse });
  if (isObj(ev.bands)) assumptions.push({ code: "scenario_bands", params: ev.bands });
  if (isObj(ev.cost)) assumptions.push({ code: "system_cost", params: ev.cost });
  if (isObj(ev.tariff)) assumptions.push({ code: "tariff", params: ev.tariff });
  if (isObj(ev.consumption)) assumptions.push({ code: "consumption", params: ev.consumption });
  if (isObj(ev.model)) assumptions.push({ code: "model", params: ev.model });
  const sources = [];
  if (isObj(ev.sun)) sources.push({ name: `${ev.sun.source || "PVGIS"} ${ev.sun.api || ""}`.trim(), dataset: ev.sun.db || null, years: ev.sun.years || null, date: ev.asOf || null, verification: "verified" });
  if (isObj(ev.tariff)) sources.push({ name: `tariff: ${ev.tariff.scheme || ""}`.trim(), date: ev.asOf || null, verification: "unverified" });
  const summary = {
    place: short(est.location, 160), market: est.market || null, currency: est.currency || null,
    recommendedKw: num(est.recommendedKw), annualConsKwh: num(est.annualConsKwh), prodKwh: num(est.prodKwh),
    annualSavingsLocal: num(est.annualSavings && est.annualSavings.local), costLocal: num(est.cost && est.cost.local),
    payback: isObj(est.payback) ? { pess: num(est.payback.pess), expc: num(est.payback.expc), opti: num(est.payback.opti) } : null,
    confidence: est.confidence && est.confidence.level ? est.confidence.level : null,
  };
  return { findings: [], confidence: isObj(est.confidence) ? est.confidence : {}, assumptions, sources, summary };
}

function verifyParts(result) {
  const a = result.assessment;
  const records = Array.isArray(a.records) ? a.records : [];
  const dims = isObj(a.dimensions) ? a.dimensions : {};
  const states = Object.fromEntries(Object.entries(dims).map(([k, v]) => [k, isObj(v) ? v.state : "none"]));
  const summary = {
    groups: states, worst: worstOf(Object.values(states)),
    byOutcome: isObj(a.tally) && isObj(a.tally.byOutcome) ? a.tally.byOutcome : null,
    confidence: isObj(a.confidence) ? a.confidence.level || null : null,
    currency: a.currency || null, market: a.market || null, operator: a.operator || null, origin: a.origin || null,
    price: num(a.system && a.system.price), dcKwp: num(a.system && a.system.dcKwp),
    place: short(a.site && a.site.place, 160), asOf: a.asOf || null,
  };
  return {
    findings: records,
    confidence: isObj(a.confidence) ? a.confidence : {},
    assumptions: distinct(records.flatMap((r) => (Array.isArray(r.assumptions) ? r.assumptions : []))),
    sources: distinct(records.flatMap((r) => (Array.isArray(r.sources) ? r.sources : []))),
    summary,
  };
}

/**
 * The row to insert for a verified attestation. Returns { ok: true, row } or { ok: false, error: "bad_snapshot" | "too_large" }.
 * @param {object} a
 * @param {"discover"|"verify"} a.kind
 * @param {object} a.inputs   what the result was computed from (from the signed envelope)
 * @param {object} a.result   what the engine returned (without the envelope)
 * @param {object} a.method   the method versions (from the signed envelope)
 * @param {string} a.attestId sha-256 of the signature
 */
export function buildAnalysisRow({ kind, inputs, result, method, attestId, title = null, propertyId = null }) {
  if (!isObj(inputs) || !isObj(result)) return { ok: false, error: "bad_snapshot" };
  let parts, results;
  if (kind === "discover") {
    if (!isObj(result.payback) || !isObj(result.evidence)) return { ok: false, error: "bad_snapshot" };
    parts = discoverParts(result);
    results = result;
  } else if (kind === "verify") {
    if (!isObj(result.assessment) || !Array.isArray(result.assessment.records)) return { ok: false, error: "bad_snapshot" };
    parts = verifyParts(result);
    const { records: _records, confidence: _confidence, ...rest } = result.assessment;   // kept in findings and confidence, not twice
    results = { assessment: rest, notices: isObj(result.notices) ? result.notices : {} };
  } else return { ok: false, error: "bad_snapshot" };
  const row = {
    kind, title, property_id: propertyId, inputs, results, findings: parts.findings, confidence: parts.confidence, assumptions: parts.assumptions,
    sources: parts.sources, summary: parts.summary, method_version: methodVersion(method), schema_version: SCHEMA_VERSION, attest_id: attestId,
  };
  if (JSON.stringify(row).length > MAX_ROW_BYTES) return { ok: false, error: "too_large" };
  return { ok: true, row };
}

/** A saved Verify row back into the assessment the results renderer takes, and its notices. */
export function assessmentOf(row) {
  const res = isObj(row.results) ? row.results : {};
  return { assessment: { ...(isObj(res.assessment) ? res.assessment : {}), records: Array.isArray(row.findings) ? row.findings : [], confidence: isObj(row.confidence) ? row.confidence : {} }, notices: isObj(res.notices) ? res.notices : {} };
}
