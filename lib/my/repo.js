// lib/my/repo.js: everything My VoltMira reads from and writes to the consumer database. Every function takes the signed-in person's client
// (lib/my/client.js createSessionClient), so each statement runs AS that person and row level security decides what it can touch: this file
// has no owner filter to forget, because the database applies one. An id from a URL that belongs to someone else simply finds no row.
//
// Errors are returned as codes (never the database's text, which names tables and constraints):
//   not_found  limit_reached  duplicate  invalid  forbidden  unauthenticated  unavailable
const LIST_PROPERTY = "id, name, category, location_text, annual_kwh, consumption_source, characteristics, created_at, updated_at";
const LIST_ANALYSIS = "id, kind, title, summary, property_id, method_version, schema_version, created_at";

/** A database or network error as one of the codes above. */
export function codeOf(error) {
  if (!error) return null;
  const c = String(error.code || ""), m = String(error.message || "");
  if (c === "PGRST116") return "not_found";
  if (c === "23505") return "duplicate";
  if (c === "23503") return "not_found";   // a property or an older version that is not the person's own
  if (c === "23514" || c === "23502" || c === "22P02" || c === "22001" || c === "22003") return "invalid";
  if (c === "P0001" && /limit_reached/.test(m)) return "limit_reached";
  if (c === "PGRST301" || /JWT/i.test(m)) return "unauthenticated";
  if (c === "42501") return "forbidden";
  return "unavailable";
}
const fail = (error) => ({ ok: false, error: codeOf(error) });

// ---------------------------------------------------------------- profile
export async function ensureProfile(db, uid, lang) {
  const { error } = await db.from("consumer_profiles").insert({ id: uid, lang });
  if (error && codeOf(error) !== "duplicate") return fail(error);
  return { ok: true };
}
export async function getProfile(db) {
  const { data, error } = await db.from("consumer_profiles").select("id, lang").maybeSingle();
  return error ? fail(error) : { ok: true, profile: data || null };
}
export async function setLang(db, uid, lang) {
  const { data, error } = await db.from("consumer_profiles").update({ lang }).eq("id", uid).select("id");
  if (error) return fail(error);
  if (data && data.length) return { ok: true };
  return ensureProfile(db, uid, lang);   // a person who signed in before profiles existed
}

// ---------------------------------------------------------------- properties
export async function listProperties(db, { from = 0, to = 11, order = "created_at" } = {}) {
  const { data, error, count } = await db.from("properties").select(LIST_PROPERTY, { count: "exact" }).order(order === "updated_at" ? "updated_at" : "created_at", { ascending: false }).range(from, to);
  return error ? fail(error) : { ok: true, rows: data || [], total: count ?? (data || []).length };
}
/** Every property, for a menu: id and name only. At most 25 exist (the database limits them). */
export async function propertyChoices(db) {
  const { data, error } = await db.from("properties").select("id, name, category").order("name", { ascending: true }).limit(25);
  return error ? fail(error) : { ok: true, rows: data || [] };
}
export async function getProperty(db, id) {
  const { data, error } = await db.from("properties").select("*").eq("id", id).maybeSingle();
  if (error) return fail(error);
  return data ? { ok: true, row: data } : { ok: false, error: "not_found" };
}
export async function createProperty(db, row) {
  const { data, error } = await db.from("properties").insert(row).select("id").single();
  return error ? fail(error) : { ok: true, id: data.id };
}
export async function updateProperty(db, id, row) {
  const { data, error } = await db.from("properties").update(row).eq("id", id).select("id");
  if (error) return fail(error);
  return data && data.length ? { ok: true } : { ok: false, error: "not_found" };
}
export async function deleteProperty(db, id) {
  const { data, error } = await db.from("properties").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return data && data.length ? { ok: true } : { ok: false, error: "not_found" };
}

// ---------------------------------------------------------------- analyses
export async function listAnalyses(db, { from = 0, to = 11, propertyId = null, kind = null } = {}) {
  let q = db.from("analyses").select(LIST_ANALYSIS, { count: "exact" });
  if (propertyId) q = q.eq("property_id", propertyId);
  if (kind) q = q.eq("kind", kind);
  const { data, error, count } = await q.order("created_at", { ascending: false }).range(from, to);
  return error ? fail(error) : { ok: true, rows: data || [], total: count ?? (data || []).length };
}
export async function getAnalysis(db, id) {
  const { data, error } = await db.from("analyses").select("*").eq("id", id).maybeSingle();
  if (error) return fail(error);
  return data ? { ok: true, row: data } : { ok: false, error: "not_found" };
}
/**
 * Save an analysis. The same attested result saved twice (a double click, a retry after an interrupted request, a second tab) is stored once:
 * the second save finds the first and says so. { ok: true, id, duplicate }.
 */
export async function saveAnalysis(db, row) {
  const ins = await db.from("analyses").insert(row).select("id").single();
  if (!ins.error) return { ok: true, id: ins.data.id, duplicate: false };
  if (codeOf(ins.error) !== "duplicate") return fail(ins.error);
  const { data, error } = await db.from("analyses").select("id").eq("attest_id", row.attest_id).maybeSingle();
  if (error) return fail(error);
  return data ? { ok: true, id: data.id, duplicate: true } : { ok: false, error: "unavailable" };
}
/** Rename an analysis or link it to one of the person's properties (or unlink it with null). The snapshot itself cannot change. */
export async function patchAnalysis(db, id, patch) {
  const { data, error } = await db.from("analyses").update(patch).eq("id", id).select("id");
  if (error) return fail(error);
  return data && data.length ? { ok: true } : { ok: false, error: "not_found" };
}
export async function deleteAnalysis(db, id) {
  const { data, error } = await db.from("analyses").delete().eq("id", id).select("id");
  if (error) return fail(error);
  return data && data.length ? { ok: true } : { ok: false, error: "not_found" };
}
/** How many saved analyses each property has: Map of property id to count (at most 300 analyses exist, so one light query). */
export async function analysisCounts(db) {
  const { data, error } = await db.from("analyses").select("property_id").not("property_id", "is", null).limit(300);
  if (error) return fail(error);
  const m = new Map();
  for (const row of data || []) m.set(row.property_id, (m.get(row.property_id) || 0) + 1);
  return { ok: true, counts: m };
}
/** How many saved analyses are not linked to any property. */
export async function countUnlinked(db) {
  const { count, error } = await db.from("analyses").select("id", { count: "exact", head: true }).is("property_id", null);
  return error ? fail(error) : { ok: true, count: count ?? 0 };
}
export async function deleteAnalysesOfProperty(db, propertyId) {
  const { error } = await db.from("analyses").delete().eq("property_id", propertyId);
  return error ? fail(error) : { ok: true };
}

// ---------------------------------------------------------------- reports and counts
export async function listReports(db) {
  const { data, error } = await db.from("reports").select("id, analysis_id, type, status, created_at").order("created_at", { ascending: false }).limit(50);
  return error ? fail(error) : { ok: true, rows: data || [] };
}
export async function counts(db) {
  const one = async (table) => {
    const { count, error } = await db.from(table).select("id", { count: "exact", head: true });
    return error ? null : count ?? 0;
  };
  const [properties, analyses, reports] = await Promise.all([one("properties"), one("analyses"), one("reports")]);
  if (properties == null || analyses == null || reports == null) return { ok: false, error: "unavailable" };
  return { ok: true, properties, analyses, reports };
}

// ---------------------------------------------------------------- deleting your data
export async function deleteMyData(db) {
  const { error } = await db.rpc("delete_my_data");
  return error ? fail(error) : { ok: true };
}
export async function deleteMyAccount(db) {
  const { error } = await db.rpc("delete_my_account");
  return error ? fail(error) : { ok: true };
}
