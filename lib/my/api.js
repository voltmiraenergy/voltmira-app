// lib/my/api.js: the routes a signed-in person's pages call to change their data: properties, analyses, language, deleting their data.
//
// One wrapper (withUser) does what every one of them needs, in this order, so no route can skip a step:
//   1. is My VoltMira available here at all (otherwise 503, never a fallback);  2. for a change, did it come from this site (CSRF);
//   3. who is this (Supabase Auth validates the token; no user, no work);        4. per-person rate limit;
//   5. the work, as that person (row level security is the authorization);        6. the answer: codes only, never an error message.
// An id from a URL is checked to be a UUID and then simply looked up AS the person: someone else's row is "not found", exactly like a row
// that does not exist, so an id tells nobody anything.
import { myStatus } from "./env.js";
import { json, file, sameOrigin, readJson } from "./http.js";
import { openSession, whoAmI } from "./session.js";
import { clearingCookies } from "./cookies.js";
import { cleanId, analysisPath } from "./paths.js";
import { cleanProperty, cleanTitle } from "./validate.js";
import { MY_LANGS, LANG_COOKIE } from "./lang.js";
import { signingSecret, verifyAttestation } from "./attest.js";
import { buildAnalysisRow } from "./snapshots.js";
import * as repo from "./repo.js";

const STATUS = { not_found: 404, limit_reached: 409, duplicate: 409, invalid: 400, forbidden: 403, unauthenticated: 401, unavailable: 503 };
const fail = (code) => ({ status: STATUS[code] || 500, body: { error: code } });
const HOUR = 3_600_000;

/** The shared steps. `fn({ db, user, req, jar })` returns { status, body, cookies? }, or { status, file: { bytes, type, name } } for a download. */
export async function withUser(req, deps, fn, { mutate = true, limit = null } = {}) {
  const { env = process.env, limited = async () => false, createSession } = deps;
  if (!myStatus(env).available) return json(503, { error: "unavailable" }, { env });
  if (mutate && !sameOrigin(req)) return json(403, { error: "forbidden" }, { env });
  let s;
  try { s = openSession(req, { env, create: createSession }); } catch { return json(503, { error: "unavailable" }, { env }); }
  const user = await whoAmI(s.client);
  if (!user) return json(401, { error: "unauthenticated" }, { env, cookies: clearingCookies(s.jar, env) });
  if (limit && await limited(`my:${limit.key}:${user.id}`, limit.max, limit.windowMs)) return json(429, { error: "rate" }, { env, cookies: s.pending });
  try {
    const out = await fn({ db: s.client, user, req, jar: s.jar, env });
    if (out.file) return file(out.status, out.file.bytes, { type: out.file.type, name: out.file.name, env, cookies: [...s.pending, ...(out.cookies || [])] });
    return json(out.status, out.body, { env, cookies: [...s.pending, ...(out.cookies || [])] });
  } catch {
    return json(500, { error: "internal" }, { env, cookies: s.pending });
  }
}

const bad = (fields) => ({ status: 400, body: fields ? { error: "invalid", fields } : { error: "bad_request" } });

// ---------------------------------------------------------------- properties
/** The person's properties for a menu (id, name, type): what the "Save this analysis" panel offers to link an analysis to. */
export const listPropertiesApi = (req, deps) => withUser(req, deps, async ({ db }) => {
  const r = await repo.propertyChoices(db);
  return r.ok ? { status: 200, body: { ok: true, properties: r.rows } } : fail(r.error);
}, { mutate: false, limit: { key: "read", max: 240, windowMs: HOUR } });

/** One property as the tools need it to fill their own fields ("analyze this property"). Only its owner can ever read it. */
export const getPropertyApi = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const r = await repo.getProperty(db, id);
  if (!r.ok) return fail(r.error);
  const p = r.row;
  return { status: 200, body: { ok: true, property: { id: p.id, name: p.name, category: p.category, location: p.location_text, annualKwh: p.annual_kwh == null ? null : Number(p.annual_kwh), consumptionSource: p.consumption_source, characteristics: p.characteristics || {}, equipment: p.equipment || {} } } };
}, { mutate: false, limit: { key: "read", max: 240, windowMs: HOUR } });

export const createProperty = (req, deps) => withUser(req, deps, async ({ db }) => {
  const body = await readJson(req);
  if (!body) return bad();
  const c = cleanProperty(body);
  if (!c.ok) return bad(c.errors);
  const r = await repo.createProperty(db, c.row);
  return r.ok ? { status: 201, body: { ok: true, id: r.id } } : fail(r.error);
}, { limit: { key: "prop", max: 40, windowMs: HOUR } });

export const updateProperty = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const body = await readJson(req);
  if (!body) return bad();
  const c = cleanProperty(body);
  if (!c.ok) return bad(c.errors);
  const r = await repo.updateProperty(db, id, c.row);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: { key: "prop", max: 120, windowMs: HOUR } });

/** `alsoAnalyses`: delete the analyses made about this property too. Otherwise they stay, unlinked. */
export const deleteProperty = (req, deps, rawId, alsoAnalyses = false) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const found = await repo.getProperty(db, id);
  if (!found.ok) return fail(found.error);
  if (alsoAnalyses) { const a = await repo.deleteAnalysesOfProperty(db, id); if (!a.ok) return fail(a.error); }
  const r = await repo.deleteProperty(db, id);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: { key: "prop", max: 120, windowMs: HOUR } });

// ---------------------------------------------------------------- analyses
export const MAX_SAVE_BYTES = 700 * 1024;

/**
 * Save an analysis the engine produced. The body carries the engine's result and the signed envelope it came with (lib/my/attest.js);
 * nothing else in it is believed: the inputs and the method come from the envelope, the row is built here, the owner is the signed-in person.
 */
export const saveAnalysis = (req, deps) => withUser(req, deps, async ({ db, env }) => {
  const secret = signingSecret(env);
  if (!secret) return fail("unavailable");
  const body = await readJson(req, MAX_SAVE_BYTES);
  if (!body) return bad();
  const v = verifyAttestation({ attest: body.attest, result: body.result }, { secret, now: deps.now ? deps.now() : Date.now() });
  if (!v.ok) return { status: v.reason === "expired" ? 410 : 400, body: { error: v.reason === "expired" ? "expired" : "bad_attestation" } };
  let propertyId = null;
  if (body.propertyId != null) { propertyId = cleanId(body.propertyId); if (!propertyId) return bad({ propertyId: "invalid" }); }
  const t = cleanTitle(body.title ?? null);
  if (!t.ok) return bad({ title: "invalid" });
  const built = buildAnalysisRow({ kind: v.kind, inputs: v.inputs, result: body.result, method: v.method, attestId: v.id, title: t.value, propertyId });
  if (!built.ok) return built.error === "too_large" ? { status: 413, body: { error: "too_large" } } : bad();
  const r = await repo.saveAnalysis(db, built.row);
  return r.ok ? { status: r.duplicate ? 200 : 201, body: { ok: true, id: r.id, duplicate: r.duplicate, url: analysisPath(r.id) } } : fail(r.error);
}, { limit: { key: "save", max: 60, windowMs: HOUR } });

/** Rename an analysis and/or link it to one of the person's properties (null unlinks). */
export const patchAnalysis = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const body = await readJson(req);
  if (!body) return bad();
  const patch = {};
  if ("title" in body) { const t = cleanTitle(body.title); if (!t.ok) return bad({ title: "invalid" }); patch.title = t.value; }
  if ("propertyId" in body) {
    if (body.propertyId === null) patch.property_id = null;
    else { const p = cleanId(body.propertyId); if (!p) return bad({ propertyId: "invalid" }); patch.property_id = p; }
  }
  if (!Object.keys(patch).length) return bad();
  const r = await repo.patchAnalysis(db, id, patch);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: { key: "analysis", max: 200, windowMs: HOUR } });

export const deleteAnalysis = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const r = await repo.deleteAnalysis(db, id);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: { key: "analysis", max: 200, windowMs: HOUR } });

// ---------------------------------------------------------------- settings and deleting
export const patchSettings = (req, deps) => withUser(req, deps, async ({ db, user, env }) => {
  const body = await readJson(req);
  if (!body || !MY_LANGS.includes(body.lang)) return bad({ lang: "invalid" });
  const r = await repo.setLang(db, user.id, body.lang);
  if (!r.ok) return fail(r.error);
  // the shared language cookie follows the choice, so the public pages open in it too
  return { status: 200, body: { ok: true, lang: body.lang }, cookies: [{ name: LANG_COOKIE, value: body.lang, options: { path: "/", sameSite: "lax", secure: env.NODE_ENV === "production", maxAge: 31_536_000 } }] };
}, { limit: { key: "settings", max: 60, windowMs: HOUR } });

/** Empty the person's properties, analyses and reports. The sign-in and the language stay. */
export const deleteData = (req, deps) => withUser(req, deps, async ({ db }) => {
  const body = await readJson(req);
  if (!body || body.confirm !== true) return bad({ confirm: "required" });
  const r = await repo.deleteMyData(db);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: { key: "wipe", max: 5, windowMs: HOUR } });

/** Delete the person's sign-in and, with it, everything they own. The person types their address to confirm. */
export const deleteAccount = (req, deps) => withUser(req, deps, async ({ db, user, jar, env }) => {
  const body = await readJson(req);
  if (!body || typeof body.email !== "string" || !user.email || body.email.trim().toLowerCase() !== String(user.email).toLowerCase()) return bad({ email: "mismatch" });
  const r = await repo.deleteMyAccount(db);
  if (!r.ok) return fail(r.error);
  return { status: 200, body: { ok: true }, cookies: clearingCookies(jar, env) };
}, { limit: { key: "wipe", max: 3, windowMs: HOUR } });
