// lib/metaServer.js — the server side of Facebook and Instagram lead forms (lib/metaLeads.js): the Graph API calls,
// the connected pages (meta_pages, add-meta-leads.sql) and the leads the webhook announces (meta_lead_events, so each
// lead is saved once however many times Meta delivers it). The network and the database are passed in, so every
// step is tested without Meta. Server-only.
//
// Page tokens are stored sealed (lib/secretBox.js) in a table the browser cannot read at all; the person's token
// that lists the pages to choose from travels in a sealed, httpOnly cookie for 15 minutes, never to the page itself.
import { graphUrl, appSecretProof, leadFromMeta, graphErrorKind, META_STATE_TTL_MS } from "./metaLeads.js";
import { seal, open } from "./secretBox.js";
import { captureLead } from "./leadCapture.js";

const missing = (e) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
const dup = (e) => !!e && (e.code === "23505" || /duplicate key/i.test(e.message || ""));
const TIMEOUT_MS = 8000;
/** A lead whose save started this long ago and never finished (the function was stopped) may be taken up again. */
export const STALE_MS = 2 * 60 * 1000;
/** How long one webhook delivery spends saving leads; the rest wait for Meta's next delivery. */
export const BUDGET_MS = 15 * 1000;
// saved, or announced for a page no workspace has connected: never taken up again. A lead that could not be read
// stays "failed" and is fetched again by Meta's next delivery or when the page is reconnected (catchUpPage).
const FINAL = new Set(["saved", "unknown_page"]);

/** The cookie that carries the person's token while they choose a page (sealed, httpOnly, 15 minutes). */
export const PICK_COOKIE = "vm_meta_pick";

/** Where Facebook sends the installer back: one fixed address, the one registered in the Meta app. */
export const metaRedirectUri = (env = process.env) =>
  String(env.NEXT_PUBLIC_APP_URL || "https://app.voltmira.com").replace(/\/+$/, "") + "/api/meta/callback";

/** One Graph API call. Throws an Error with .code (Meta's) and .kind ("auth" | "gone" | "retry"). */
export async function graph(cfg, path, { token = null, params = {}, method = "GET", fetchImpl = fetch } = {}) {
  const url = graphUrl(cfg.version, path, { ...params, ...(token ? { access_token: token, appsecret_proof: appSecretProof(token, cfg.appSecret) } : {}) });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { method, signal: ctl.signal, headers: { "user-agent": "VoltMira/1.0" } });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || (j && j.error)) {
      const e = (j && j.error) || { message: `http_${res.status}` };
      throw Object.assign(new Error(String(e.message || "graph_error").slice(0, 300)), {
        code: e.code ?? null, kind: res.status >= 500 ? "retry" : graphErrorKind(e),
      });
    }
    return j || {};
  } catch (e) {
    if (e?.name === "AbortError") throw Object.assign(new Error("timeout"), { code: null, kind: "retry" });
    if (e && typeof e === "object" && !e.kind) e.kind = "retry";
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** The sign-in's code for a long-lived user token (about 60 days; the page tokens drawn from it do not expire). */
export async function exchangeCode(cfg, { code, redirectUri, fetchImpl = fetch }) {
  const short = await graph(cfg, "oauth/access_token", { params: { client_id: cfg.appId, client_secret: cfg.appSecret, redirect_uri: redirectUri, code }, fetchImpl });
  if (!short.access_token) throw Object.assign(new Error("no_token"), { code: null, kind: "auth" });
  const long = await graph(cfg, "oauth/access_token", {
    params: { grant_type: "fb_exchange_token", client_id: cfg.appId, client_secret: cfg.appSecret, fb_exchange_token: short.access_token }, fetchImpl,
  }).catch(() => ({}));
  return String(long.access_token || short.access_token);
}

/** The pages the person manages, each with its own token: [{ id, name, token }]. */
export async function listPages(cfg, userToken, { fetchImpl = fetch } = {}) {
  const j = await graph(cfg, "me/accounts", { token: userToken, params: { fields: "id,name,access_token", limit: 100 }, fetchImpl });
  return (Array.isArray(j.data) ? j.data : [])
    .filter((p) => /^\d{1,30}$/.test(String(p?.id || "")) && p.access_token)
    .map((p) => ({ id: String(p.id), name: String(p.name || "").trim().slice(0, 120) || String(p.id), token: String(p.access_token) }));
}

/** Subscribe VoltMira's app to the page's new leads, or take the subscription back. */
export async function subscribePage(cfg, page, { fetchImpl = fetch } = {}) {
  const j = await graph(cfg, `${page.id}/subscribed_apps`, { token: page.token, method: "POST", params: { subscribed_fields: "leadgen" }, fetchImpl });
  return j.success === true;
}
export async function unsubscribePage(cfg, page, { fetchImpl = fetch } = {}) {
  const j = await graph(cfg, `${page.id}/subscribed_apps`, { token: page.token, method: "DELETE", fetchImpl });
  return j.success === true;
}

/** One lead, as the page's token may read it. Without the platform field (an API that lacks it) it counts as Facebook. */
export async function fetchLead(cfg, leadgenId, pageToken, { fetchImpl = fetch } = {}) {
  try {
    return await graph(cfg, leadgenId, { token: pageToken, params: { fields: "id,created_time,field_data,form_id,ad_id,platform,is_organic" }, fetchImpl });
  } catch (e) {
    if (Number(e?.code) === 100 && /platform/i.test(e?.message || "")) {
      return graph(cfg, leadgenId, { token: pageToken, params: { fields: "id,created_time,field_data,form_id,ad_id,is_organic" }, fetchImpl });
    }
    throw e;
  }
}

/**
 * Connect a page to a workspace: subscribed to the app, its token stored sealed. A page another workspace already
 * has is refused (its leads go to one place only); the same workspace connecting it again renews it.
 * @returns {Promise<{ ok: true } | { ok: false, error: "needs_db"|"taken"|"failed"|"save" }>}
 */
export async function connectPage(db, cfg, { companyId, userId, page, key, fetchImpl = fetch, now = new Date() }) {
  const { data: cur, error } = await db.from("meta_pages").select("page_id, company_id").eq("page_id", page.id).maybeSingle();
  if (missing(error)) return { ok: false, error: "needs_db" };
  if (error) return { ok: false, error: "save" };
  if (cur && cur.company_id !== companyId) return { ok: false, error: "taken" };
  let ok = false;
  try { ok = await subscribePage(cfg, page, { fetchImpl }); } catch { ok = false; }
  if (!ok) return { ok: false, error: "failed" };
  const row = {
    page_id: page.id, company_id: companyId, page_name: page.name, token_enc: seal({ t: page.token }, key),
    connected_by: userId || null, connected_at: now.toISOString(), broken_at: null, broken_reason: null,
  };
  const { error: wErr } = await db.from("meta_pages").upsert(row, { onConflict: "page_id" });
  return wErr ? { ok: false, error: missing(wErr) ? "needs_db" : "save" } : { ok: true };
}

/** Disconnect a workspace's page: the subscription taken back at Meta (when Meta still answers) and the token deleted. */
export async function disconnectPage(db, cfg, { companyId, pageId, key, fetchImpl = fetch }) {
  const { data: row, error } = await db.from("meta_pages").select("page_id, company_id, token_enc").eq("page_id", pageId).eq("company_id", companyId).maybeSingle();
  if (missing(error)) return { ok: false, error: "needs_db" };
  if (error || !row) return { ok: false, error: "not_found" };
  try {
    const token = open(row.token_enc, key).t;
    if (cfg && token) await unsubscribePage(cfg, { id: row.page_id, token }, { fetchImpl });
  } catch { /* Meta no longer accepts the token, or the key changed: deleting it here is what matters */ }
  const { error: dErr } = await db.from("meta_pages").delete().eq("page_id", pageId).eq("company_id", companyId);
  return dErr ? { ok: false, error: "save" } : { ok: true };
}

/** The workspace's pages whose leads cannot be read now (to connect again), for the dashboard. [] before add-meta-leads.sql. */
export async function brokenPages(db, companyId) {
  if (!companyId) return [];
  const { data, error } = await db.from("meta_pages").select("page_id, page_name, broken_at").eq("company_id", companyId).not("broken_at", "is", null);
  if (error || !Array.isArray(data)) return [];
  return data.map((p) => ({ id: String(p.page_id), name: String(p.page_name || "").trim(), since: p.broken_at }));
}

/** The person's token while they choose a page, sealed for the cookie. */
export const sealPick = ({ userId, companyId, token, nowMs }, key) =>
  seal({ u: String(userId), c: String(companyId), t: String(token), e: nowMs + META_STATE_TTL_MS }, key);

/** The token in the cookie, while it is this person's, of this workspace, and fresh; else null. */
export function openPick(raw, { userId, companyId, nowMs }, key) {
  try {
    const p = open(raw, key);
    return p && p.u === String(userId) && p.c === String(companyId) && Number(p.e) > nowMs && p.t ? String(p.t) : null;
  } catch {
    return null;
  }
}

/**
 * Take a lead to save it: one delivery at a time. A lead already saved (or recorded as not ours) is a duplicate;
 * one being saved right now by another delivery too (if that one fails, its own answer makes Meta deliver again);
 * one whose earlier attempt failed, or stopped half-way long ago, is taken up again.
 * @returns {Promise<"claimed"|"duplicate"|"needs_db"|"failed">}
 */
async function claim(db, ev, nowMs) {
  const nowIso = new Date(nowMs).toISOString();
  const ins = await db.from("meta_lead_events").insert({ leadgen_id: ev.leadgenId, page_id: ev.pageId, status: "working", created_at: nowIso, updated_at: nowIso });
  if (!ins.error) return "claimed";
  if (missing(ins.error)) return "needs_db";
  if (!dup(ins.error)) return "failed";
  const { data: prior, error } = await db.from("meta_lead_events").select("status, updated_at").eq("leadgen_id", ev.leadgenId).maybeSingle();
  if (error || !prior) return "failed";
  if (FINAL.has(prior.status)) return "duplicate";
  const staleIso = new Date(nowMs - STALE_MS).toISOString();
  if (prior.status === "working" && !(Date.parse(prior.updated_at) < nowMs - STALE_MS)) return "duplicate";
  // compare-and-set: of two deliveries taking it up at once, one wins
  let q = db.from("meta_lead_events").update({ status: "working", error: null, updated_at: nowIso }).eq("leadgen_id", ev.leadgenId).eq("status", prior.status);
  if (prior.status === "working") q = q.lt("updated_at", staleIso);
  const { data: got, error: uErr } = await q.select("leadgen_id");
  if (uErr) return "failed";
  return Array.isArray(got) && got.length ? "claimed" : "duplicate";
}

const broken = (db, pageId, reason, nowMs) =>
  db.from("meta_pages").update({ broken_at: new Date(nowMs).toISOString(), broken_reason: String(reason || "").slice(0, 200) }).eq("page_id", pageId);

const mark = (db, ev, status, nowMs, { error = null, companyId = null, leadId = null } = {}) =>
  db.from("meta_lead_events").update({
    status, error: error ? String(error).slice(0, 300) : null, updated_at: new Date(nowMs).toISOString(),
    ...(companyId ? { company_id: companyId } : {}), ...(leadId ? { lead_id: leadId } : {}),
  }).eq("leadgen_id", ev.leadgenId);

/**
 * Save the leads of one webhook delivery, each once. Meta delivers again when the answer is an error, so `retry`
 * is set only for a passing failure (Meta or the database slow or down, or the time ran out). A page no longer
 * connected is recorded and left alone. A lead the page's token may not read (Meta took the access back, or the
 * page's access to leads changed) marks the page for reconnecting and is kept, to be read when it is reconnected.
 * @param {object} db  the service role
 * @param {object[]} events  parseLeadgen(body)
 * @returns {Promise<{ retry: boolean, results: { leadgenId: string, status: string }[] }>}
 */
export async function handleLeadgen(db, events, { cfg, key, fetchImpl = fetch, capture = captureLead, clock = Date.now, budgetMs = BUDGET_MS }) {
  let retry = false;
  const results = [];
  const start = clock();
  const done = (ev, status) => results.push({ leadgenId: ev.leadgenId, status });
  for (const ev of events) {
    if (clock() - start > budgetMs) { retry = true; done(ev, "later"); continue; }
    const c = await claim(db, ev, clock());
    if (c === "needs_db") { done(ev, "needs_db"); continue; }
    if (c === "failed") { retry = true; done(ev, "failed"); continue; }
    if (c === "duplicate") { done(ev, "duplicate"); continue; }

    const { data: page, error: pErr } = await db.from("meta_pages").select("page_id, company_id, token_enc").eq("page_id", ev.pageId).maybeSingle();
    if (pErr) { await mark(db, ev, "failed", clock(), { error: "page_read" }); retry = true; done(ev, "failed"); continue; }
    if (!page) { await mark(db, ev, "unknown_page", clock()); done(ev, "unknown_page"); continue; }
    let token = null;
    try { token = open(page.token_enc, key).t || null; } catch { token = null; }
    if (!token) {
      await broken(db, ev.pageId, "token_unreadable", clock());
      await mark(db, ev, "failed", clock(), { error: "token_unreadable", companyId: page.company_id });
      done(ev, "kept");
      continue;
    }

    let lead;
    try {
      lead = await fetchLead(cfg, ev.leadgenId, token, { fetchImpl });
    } catch (e) {
      // Meta answers "not found" also when the token lacks access to the page's leads: right after the webhook
      // announced it, that is the likelier reading, so both wait for the page to be reconnected
      if (e?.kind === "auth" || e?.kind === "gone") {
        await broken(db, ev.pageId, e.message || e.kind, clock());
        await mark(db, ev, "failed", clock(), { error: e.message || e.kind, companyId: page.company_id });
        done(ev, "kept");
      } else {
        await mark(db, ev, "failed", clock(), { error: e?.message || "fetch", companyId: page.company_id });
        retry = true;
        done(ev, "failed");
      }
      continue;
    }

    const m = leadFromMeta(lead);
    let r = null;
    try {
      r = await capture(db, {
        companyId: page.company_id,
        name: m.name || m.email || m.phone || (m.channel === "instagram" ? "Instagram" : "Facebook"),
        phone: m.phone, email: m.email, address: m.address, message: m.message, via: m.channel, channel: m.channel,
      });
    } catch {
      r = null;
    }
    if (!r || !r.ok) { await mark(db, ev, "failed", clock(), { error: "capture", companyId: page.company_id }); retry = true; done(ev, "failed"); continue; }
    await mark(db, ev, "saved", clock(), { companyId: page.company_id, leadId: r.leadId });
    await db.from("meta_pages").update({ last_lead_at: new Date(clock()).toISOString(), broken_at: null, broken_reason: null }).eq("page_id", ev.pageId);
    done(ev, "saved");
  }
  return { retry, results };
}

/**
 * After a page is connected again: the leads it announced while its connection was broken (or Meta was down for
 * longer than its own retries), newest first, read and saved now.
 */
export async function catchUpPage(db, cfg, { pageId, key, fetchImpl = fetch, capture = captureLead, clock = Date.now }) {
  const { data, error } = await db.from("meta_lead_events").select("leadgen_id, page_id")
    .eq("page_id", pageId).eq("status", "failed").order("created_at", { ascending: false }).limit(50);
  if (error || !Array.isArray(data) || !data.length) return { retry: false, results: [] };
  return handleLeadgen(db, data.map((r) => ({ leadgenId: String(r.leadgen_id), pageId: String(r.page_id) })), { cfg, key, fetchImpl, capture, clock });
}
