// lib/proposalVersions.js: every version of a client's offer, exactly as it was shown (table proposal_versions,
// supabase/add-proposal-versions.sql). The link (proposals.code) never changes; "Update the offer" adds version N+1
// instead of overwriting version N, so the record of what the client received, and of the version they accepted,
// stays as it was. An offer cannot be updated once accepted (lib/actions.js regenerateProposal), so the version an
// accepted offer was accepted on is its latest.
//
// Before the migration runs the table is missing: the offer is still made and updated as before, and the installer is
// told the history is not being kept (never that it is). Pure apart from the Supabase client it is handed.

/** The table (or one of its columns) is not in this database yet. */
export function isMissingTable(e) {
  return !!e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "42703"
    || /proposal_versions|does not exist|schema cache/i.test(String(e.message || "")));
}

/** The number of a snapshot (an offer made before versions existed is version 1). */
export const versionOf = (snap) => Math.max(1, Math.floor(Number(snap?.version) || 1));

/** The reference printed on the offer: the code, and the version from the second one on ("k7m2qx9a-v2"). */
export const offerRef = (code, version) => (Number(version) > 1 ? `${code}-v${Math.floor(Number(version))}` : String(code || ""));

/**
 * The highest version recorded for an offer. @returns {Promise<{version: number|null, missing: boolean, error?: any}>}
 * version null: none recorded yet (or the table is missing).
 */
export async function latestVersion(sb, code) {
  const { data, error } = await sb.from("proposal_versions").select("version").eq("code", code)
    .order("version", { ascending: false }).limit(1).maybeSingle();
  if (error) return { version: null, missing: isMissingTable(error), error };
  return { version: data ? Number(data.version) : null, missing: false };
}

/**
 * Record one version. @returns {Promise<{ok: boolean, missing?: boolean, error?: string}>}
 * Never throws: the offer itself is already saved; the caller tells the installer whether the history was.
 */
export async function recordVersion(sb, { code, companyId, version, snapshot, userId = null, at = null }) {
  try {
    const { error } = await sb.from("proposal_versions").insert({
      code, company_id: companyId, version, snapshot, created_by: userId, ...(at ? { created_at: at } : {}),
    });
    if (!error) return { ok: true };
    if (isMissingTable(error)) return { ok: false, missing: true };
    return { ok: false, error: error.code === "23505" ? "duplicate" : "save_failed" };
  } catch {
    return { ok: false, error: "save_failed" };
  }
}

const num = (v) => (v == null || v === "" ? null : Number(v));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const gearLine = (l) => [l?.kind, l?.brand, l?.model, l?.spec, Number(l?.qty) || 0].map((x) => String(x ?? "").trim()).join("|");
// the equipment the client sees: the installer's labour line is not equipment, and its cost never reaches the client
const gearOf = (s) => (Array.isArray(s?.bom) ? s.bom : []).filter((l) => Number(l?.qty) > 0 && l?.kind !== "labour").map(gearLine).sort();
const battOf = (s) => (s?.batt ? Math.max(0, Number(s.battKwh) || 0) : 0);
// the engine settings that change figures, without the exchange rates and the offer's lists (said on their own)
const engineOf = (s) => {
  const { fx, offerTerms, ...rest } = s?.engine || {};
  return rest;
};

/**
 * What changed from one version to the next, in the terms an installer edits: the system, the equipment, the
 * client's consumption and price, the instalment, the variants, the lists, the payment stages, the introduction, the
 * client's details, the calculation settings, the exchange rates. [] = the same offer issued again (new dates only).
 * @returns {{k: string, from?: number|null, to?: number|null}[]}
 */
export function versionChanges(prev, next) {
  if (!prev || !next) return [];
  const out = [];
  const numeric = [["kw", (s) => num(s.kw)], ["batt", battOf], ["cons", (s) => num(s.cons)], ["price", (s) => num(s.price)], ["loan", (s) => num(s.loanMonthly ?? s.loan) || 0]];
  for (const [k, get] of numeric) {
    const a = get(prev), b = get(next);
    if (!same(a, b)) out.push({ k, from: a, to: b });
  }
  if (!same(gearOf(prev), gearOf(next))) out.push({ k: "gear" });
  if (!same(prev.options || [], next.options || [])) out.push({ k: "options" });
  if (!same(prev.engine?.offerTerms, next.engine?.offerTerms)) out.push({ k: "terms" });
  if (!same(prev.paySchedule, next.paySchedule)) out.push({ k: "pay" });
  if (!same(prev.intro || "", next.intro || "")) out.push({ k: "intro" });
  if (!same([prev.client, prev.address, prev.title], [next.client, next.address, next.title])) out.push({ k: "client" });
  if (!same(prev.useMonthly ? prev.consMonthly : null, next.useMonthly ? next.consMonthly : null) || !same(prev.tariffMode, next.tariffMode)) out.push({ k: "usage" });
  if (!same(engineOf(prev), engineOf(next)) || !same(prev.vatRatePct, next.vatRatePct) || !same(prev.yieldOverride, next.yieldOverride)) out.push({ k: "settings" });
  if (!same(prev.engine?.fx, next.engine?.fx) || !same(prev.offerCurrency, next.offerCurrency)) out.push({ k: "fx" });
  if (!same(prev.roofPlanes, next.roofPlanes) || !same(prev.roofPhoto, next.roofPhoto)) out.push({ k: "roof" });
  return out;
}

/**
 * The versions of one offer for the installer: newest first, each with what changed from the one before, and which
 * one the client accepted. Snapshots stay on the server. @returns {Promise<{missing: boolean, versions: object[]}>}
 */
export async function versionHistory(sb, { code, acceptedAt = null }) {
  const { data, error } = await sb.from("proposal_versions").select("version, snapshot, created_at")
    .eq("code", code).order("version", { ascending: true }).limit(100);
  if (error) return { missing: isMissingTable(error), versions: [] };
  const rows = data || [];
  const last = rows.length ? rows[rows.length - 1].version : null;
  const versions = rows.map((r, i) => ({
    version: r.version,
    at: r.created_at,
    changes: i === 0 ? null : versionChanges(rows[i - 1].snapshot, r.snapshot),
    current: r.version === last,
    accepted: !!acceptedAt && r.version === last,
  }));
  return { missing: false, versions: versions.reverse() };
}
