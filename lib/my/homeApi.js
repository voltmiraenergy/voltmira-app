// lib/my/homeApi.js: the routes behind the home after the check (lib/my/home.js): a property's bills and production readings, its home file,
// and where each installer question of a saved check stands. Every one goes through withUser (lib/my/api.js): same site, signed in, rate
// limited, and run AS the person, so a property or a check that is not theirs is simply "not found".
import { withUser } from "./api.js";
import { readJson } from "./http.js";
import { cleanId } from "./paths.js";
import { cleanBill, cleanReading, cleanItem, cleanQuestionState, cleanMonth, estimateOf } from "./home.js";
import { assessmentOf } from "./snapshots.js";
import { getSunFactors } from "../sunshine.js";
import * as repo from "./repo.js";

const STATUS = { not_found: 404, limit_reached: 409, duplicate: 409, invalid: 400, forbidden: 403, unauthenticated: 401, unavailable: 503 };
const fail = (code) => ({ status: STATUS[code] || 500, body: { error: code } });
const bad = (fields) => ({ status: 400, body: fields ? { error: "invalid", fields } : { error: "bad_request" } });
const HOUR = 3_600_000;
const WRITE = { key: "home", max: 300, windowMs: HOUR };

const today = (deps) => (deps.now ? new Date(deps.now()) : new Date());

// The property is looked up AS the person before anything is written to it. The database would refuse a row on someone else's property
// anyway (the composite key to the owner's property), but a month that property already has would trip the one-row-per-month rule first and
// answer "duplicate": the lookup makes every such attempt the same plain "not found".
async function ownProperty(db, id) {
  const r = await repo.getProperty(db, id);
  return r.ok ? null : fail(r.error);
}

// ---------------------------------------------------------------- bills and readings
function monthlyRoutes(clean, save, remove) {
  const post = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
    const id = cleanId(rawId);
    if (!id) return fail("not_found");
    const body = await readJson(req);
    if (!body) return bad();
    const c = clean(body, { today: today(deps) });
    if (!c.ok) return bad(c.errors);
    const notOwn = await ownProperty(db, id);
    if (notOwn) return notOwn;
    const r = await save(db, id, c.row);
    return r.ok ? { status: r.replaced ? 200 : 201, body: { ok: true, id: r.id, replaced: r.replaced } } : fail(r.error);
  }, { limit: WRITE });
  const del = (req, deps, rawId, rawMonth) => withUser(req, deps, async ({ db }) => {
    const id = cleanId(rawId);
    const month = cleanMonth(rawMonth, today(deps));
    if (!id) return fail("not_found");
    if (!month) return bad({ month: "invalid" });
    const r = await remove(db, id, month);
    return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
  }, { limit: WRITE });
  return { post, del };
}
const bills = monthlyRoutes(cleanBill, repo.saveBill, repo.deleteBill);
const readings = monthlyRoutes(cleanReading, repo.saveReading, repo.deleteReading);
export const saveBillApi = bills.post;
export const deleteBillApi = bills.del;
export const saveReadingApi = readings.post;
export const deleteReadingApi = readings.del;

// ---------------------------------------------------------------- the home file
export const createItemApi = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const body = await readJson(req);
  if (!body) return bad();
  const c = cleanItem(body);
  if (!c.ok) return bad(c.errors);
  const notOwn = await ownProperty(db, id);
  if (notOwn) return notOwn;
  const r = await repo.createItem(db, id, c.row);
  return r.ok ? { status: 201, body: { ok: true, id: r.id } } : fail(r.error);
}, { limit: WRITE });

export const updateItemApi = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const body = await readJson(req);
  if (!body) return bad();
  const c = cleanItem(body);
  if (!c.ok) return bad(c.errors);
  const r = await repo.updateItem(db, id, c.row);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: WRITE });

export const deleteItemApi = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const r = await repo.deleteItem(db, id);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: WRITE });

// ---------------------------------------------------------------- the sun of each month
// How sunny each month with a reading actually was at the house, from NASA POWER (lib/sunshine.js), so a dull month is weighed against the
// sky it had. Only the coordinates of the property's saved estimate are sent; nothing about the person. Kept in this server's memory until a
// new month completes (the cache key carries the month), with a short wait: if NASA is slow the page shows the readings without the weather.
const SUN_CACHE = new Map();
const memCache = {
  async get(k) { return SUN_CACHE.get(k); },
  async set(k, v) { if (SUN_CACHE.size > 500) SUN_CACHE.delete(SUN_CACHE.keys().next().value); SUN_CACHE.set(k, v); },
};
// the page asks for this after it has drawn, so a longer wait costs the person nothing: NASA's ten years of daily values can take a while
export const SUN_WAIT_MS = 15000;

export const sunApi = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const notOwn = await ownProperty(db, id);
  if (notOwn) return notOwn;
  const [est, rd] = await Promise.all([repo.latestAnalysis(db, id, "discover"), repo.listReadings(db, id)]);
  if (!est.ok) return fail(est.error);
  if (!rd.ok) return fail(rd.error);
  const e = estimateOf(est.row);
  if (!e || e.lat == null || e.lon == null) return { status: 200, body: { ok: true, sun: null, reason: "no_place" } };
  const years = [...new Set(rd.rows.map((r) => Number(String(r.month).slice(0, 4))))].sort().slice(-2);
  if (!years.length) return { status: 200, body: { ok: true, sun: {}, reason: null } };
  const now = today(deps);
  const base = deps.fetchImpl || fetch;
  const timed = (url, opts) => base(url, { ...opts, signal: AbortSignal.timeout(SUN_WAIT_MS) });
  const sun = {};
  let failed = false;
  await Promise.all(years.map(async (year) => {
    try { sun[year] = await getSunFactors({ lat: e.lat, lon: e.lon, year, today: now, fetchImpl: timed, cache: deps.sunCache || memCache }); }
    catch { failed = true; }
  }));
  return { status: 200, body: { ok: true, sun, reason: failed ? "unreachable" : null } };
}, { mutate: false, limit: { key: "sun", max: 120, windowMs: HOUR } });

// ---------------------------------------------------------------- the installer's questions
/**
 * Mark one question of a saved check as asked, answered or settled, with the answer as a note. status null takes it back to "not asked yet".
 * Only a question the check itself asks can be marked.
 */
export const saveQuestionApi = (req, deps, rawId) => withUser(req, deps, async ({ db }) => {
  const id = cleanId(rawId);
  if (!id) return fail("not_found");
  const body = await readJson(req);
  if (!body) return bad();
  const found = await repo.getAnalysis(db, id);
  if (!found.ok) return fail(found.error);
  if (found.row.kind !== "verify") return bad({ code: "invalid" });
  const codes = new Set(((assessmentOf(found.row).assessment.questions) || []).map((q) => q && q.code));
  if (body.status === null) {
    if (typeof body.code !== "string" || !codes.has(body.code)) return bad({ code: "invalid" });
    const r = await repo.clearQuestionState(db, id, body.code);
    return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
  }
  const c = cleanQuestionState(body);
  if (!c.ok) return bad(c.errors);
  if (!codes.has(c.row.code)) return bad({ code: "invalid" });
  const r = await repo.saveQuestionState(db, id, c.row);
  return r.ok ? { status: 200, body: { ok: true } } : fail(r.error);
}, { limit: WRITE });
