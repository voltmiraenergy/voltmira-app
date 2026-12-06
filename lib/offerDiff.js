// lib/offerDiff.js — what changed between two checks of the same offer: the installer answered, sent a revised offer, or the person corrected
// a number. It compares the numbers that matter most and the state of each finding, and says which questions were cleared and which are new.
// Pure; codes and numbers only.
const KEY_FIELDS = [
  ["stated", "priceTotal"], ["stated", "dcKwp"], ["stated", "acKw"], ["stated", "batteryKwhUsable"], ["stated", "batteryKwhNominal"],
  ["claims", "annualKwh"], ["claims", "annualSavings"], ["claims", "paybackYears"], ["terms", "validityDays"], ["terms", "workmanshipYears"],
];
const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
const val = (o, g, k) => { const f = o && o[g] && o[g][k]; const v = f && f.value; return v == null || v === "" ? null : Number(v); };
const same = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));

/**
 * @param {{ offer: object, assessment: object }} before
 * @param {{ offer: object, assessment: object }} after
 * @returns {{ numbers: {key:string, before:number|null, after:number|null}[], findings: {id:string, code:string, before:string, after:string}[],
 *             cleared: string[], added: string[], topologyChanged: boolean, any: boolean }}
 */
export function diffChecks(before, after) {
  const numbers = [];
  for (const [g, k] of KEY_FIELDS) {
    const a = val(before.offer, g, k), b = val(after.offer, g, k);
    if (!same(a, b)) numbers.push({ key: `${g}.${k}`, before: a, after: b });
  }
  const topologyChanged = (before.offer && before.offer.topology) !== (after.offer && after.offer.topology);
  const prev = new Map(((before.assessment && before.assessment.records) || []).map((r) => [r.id, r]));
  const findings = [];
  for (const r of (after.assessment && after.assessment.records) || []) {
    const p = prev.get(r.id);
    if (p && stateOf(p) !== stateOf(r)) findings.push({ id: r.id, code: r.code, before: stateOf(p), after: stateOf(r) });
  }
  const qs = (a) => new Set(((a && a.questions) || []).filter((q) => Array.isArray(q.from) && q.from.length).map((q) => q.code));
  const qa = qs(before.assessment), qb = qs(after.assessment);
  const cleared = [...qa].filter((c) => !qb.has(c));
  const added = [...qb].filter((c) => !qa.has(c));
  return { numbers, findings, cleared, added, topologyChanged, any: !!(numbers.length || findings.length || cleared.length || added.length || topologyChanged) };
}
