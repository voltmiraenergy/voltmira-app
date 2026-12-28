// lib/metaLeads.js — the pure parts of Facebook and Instagram lead forms (the dashboard's fifth item, 2026-12-23).
//
// An installer connects a Facebook page from Settings, Notifications (lib/metaActions.js, app/api/meta/*). VoltMira's
// Meta app is then subscribed to that page's "leadgen" webhook; when someone sends one of the page's lead forms, on
// Facebook or on the Instagram account linked to the page, Meta posts the lead's id to app/api/meta/webhook, the
// server reads the lead with the page's token (stored sealed, lib/secretBox.js) and saves it through the same intake
// as every other lead (lib/leadCapture.js), with the channel already set and the installer alerted.
//
// Needs VoltMira's own Meta app, which Meta reviews before it may read leads (leads_retrieval). Until the server has
// META_APP_ID, META_APP_SECRET, META_VERIFY_TOKEN and CREDENTIALS_SECRET_KEY, the feature says it is not switched on.
// Pure: node:crypto only, no network, no database.
import crypto from "node:crypto";
import { keyFromEnv } from "./secretBox.js";

/** The Graph API version, unless the server names another (Meta keeps each version for about two years). */
export const GRAPH_VERSION = "v24.0";
/** What the connection asks for: the pages the person manages, subscribing a page to the app, reading its leads. */
export const META_SCOPES = ["pages_show_list", "pages_manage_metadata", "pages_read_engagement", "leads_retrieval"];
/** How long the connect link, and the list of pages to choose from, stay valid. */
export const META_STATE_TTL_MS = 15 * 60 * 1000;

/** The server's Meta settings, or null while any of them is missing (the feature is then off). */
export function metaConfig(env = process.env) {
  const appId = String(env.META_APP_ID || "").trim();
  const appSecret = String(env.META_APP_SECRET || "").trim();
  const verifyToken = String(env.META_VERIFY_TOKEN || "").trim();
  const v = String(env.META_GRAPH_VERSION || "").trim();
  const version = /^v\d{1,2}\.\d$/.test(v) ? v : GRAPH_VERSION;
  // an app on "Facebook Login for Business" asks for a configuration (made in the Meta app with the same
  // permissions) instead of a list of permissions
  const c = String(env.META_LOGIN_CONFIG_ID || "").trim();
  const configId = /^\d{5,30}$/.test(c) ? c : null;
  if (!/^\d{5,20}$/.test(appId) || appSecret.length < 16 || verifyToken.length < 16) return null;
  // the page tokens are stored sealed: with no key, nothing is stored and the feature stays off
  if (!keyFromEnv(env.CREDENTIALS_SECRET_KEY || env.INVERTER_SECRET_KEY)) return null;
  return { appId, appSecret, verifyToken, version, configId };
}

/** Meta's proof that a call carrying `token` comes from the app's own server (appsecret_proof). */
export const appSecretProof = (token, appSecret) => crypto.createHmac("sha256", appSecret).update(String(token)).digest("hex");

/** A Graph API address with its query. */
export function graphUrl(version, path, params = {}) {
  const u = new URL(`https://graph.facebook.com/${version}/${String(path).replace(/^\/+/, "")}`);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") u.searchParams.set(k, String(v));
  return u.toString();
}

/** Facebook's sign-in dialog that asks the installer for their pages. */
export function connectUrl({ appId, version, redirectUri, state, configId = null }) {
  const u = new URL(`https://www.facebook.com/${version}/dialog/oauth`);
  u.searchParams.set("client_id", appId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  if (configId) u.searchParams.set("config_id", configId);
  else u.searchParams.set("scope", META_SCOPES.join(","));
  u.searchParams.set("response_type", "code");
  return u.toString();
}

/** The webhook came from Meta: X-Hub-Signature-256 is the app secret's HMAC-SHA256 of the raw body. */
export function verifySignature(rawBody, header, appSecret) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(String(header || "").trim());
  if (!m || !appSecret) return false;
  const want = crypto.createHmac("sha256", appSecret).update(rawBody).digest();
  const got = Buffer.from(m[1], "hex");
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

/** Meta checking the webhook address (a GET when it is set up): the challenge to echo back, or null. */
export function verifyChallenge(params, verifyToken) {
  const get = (k) => (typeof params?.get === "function" ? params.get(k) : params?.[k]);
  const mode = get("hub.mode"), token = String(get("hub.verify_token") || ""), challenge = String(get("hub.challenge") || "");
  if (mode !== "subscribe" || !verifyToken || !challenge || challenge.length > 200) return null;
  const a = Buffer.from(token), b = Buffer.from(String(verifyToken));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? challenge : null;
}

const ID = /^\d{1,30}$/;

/** The new leads in a webhook delivery: [{ leadgenId, pageId, formId, adId, createdTime }]. Anything else is skipped. */
export function parseLeadgen(body) {
  if (!body || body.object !== "page" || !Array.isArray(body.entry)) return [];
  const out = [];
  const seen = new Set();
  for (const e of body.entry) {
    for (const c of Array.isArray(e?.changes) ? e.changes : []) {
      if (c?.field !== "leadgen" || !c.value) continue;
      const v = c.value;
      const leadgenId = String(v.leadgen_id ?? "");
      const pageId = String(v.page_id ?? e.id ?? "");
      if (!ID.test(leadgenId) || !ID.test(pageId) || seen.has(leadgenId)) continue;
      seen.add(leadgenId);
      out.push({ leadgenId, pageId, formId: ID.test(String(v.form_id ?? "")) ? String(v.form_id) : null,
        adId: ID.test(String(v.ad_id ?? "")) ? String(v.ad_id) : null, createdTime: Number(v.created_time) || null });
    }
  }
  return out;
}

// Meta's standard questions the installer gets as such; the ones about the person's identity or private life
// (birth date, gender, marital status, ID numbers...) are never kept, whatever the form asked.
const KEEP = new Set(["full_name", "first_name", "last_name", "email", "phone_number", "street_address", "city", "state", "province",
  "post_code", "zip_code", "zip", "country", "company_name", "job_title", "work_email", "work_phone_number"]);
const NEVER = /^(date_of_birth|dob|birth|gender|marital_status|relationship_status|military_status|national_id|id_|cpf|dni|nit|rut|ssn|passport)/i;
const first = (f) => String((Array.isArray(f?.values) ? f.values[0] : f?.values) ?? "").trim();
const human = (key) => String(key).replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();

/**
 * A Meta lead (GET /{leadgen-id}?fields=field_data,platform,...) as the lead intake wants it.
 * @returns {{ name: string, phone: string, email: string, address: string, message: string, channel: "facebook"|"instagram" }}
 */
export function leadFromMeta(lead) {
  const fields = Array.isArray(lead?.field_data) ? lead.field_data : [];
  const f = {};
  const custom = [];
  for (const x of fields) {
    const key = String(x?.name || "").trim();
    const val = first(x);
    if (!key || !val) continue;
    if (NEVER.test(key)) continue;
    if (KEEP.has(key.toLowerCase())) { f[key.toLowerCase()] = val.slice(0, 200); continue; }
    // the installer's own questions (the roof, the monthly bill, when they want it): kept as text
    custom.push(`${human(key).slice(0, 80)}: ${val.slice(0, 200)}`);
  }
  const name = f.full_name || [f.first_name, f.last_name].filter(Boolean).join(" ");
  const address = [f.street_address, f.city, f.state || f.province, f.post_code || f.zip_code || f.zip, f.country].filter(Boolean).join(", ");
  const platform = String(lead?.platform || "").toLowerCase();
  return {
    name: name.slice(0, 120),
    phone: (f.phone_number || f.work_phone_number || "").slice(0, 40),
    email: (f.email || f.work_email || "").slice(0, 120),
    address: address.slice(0, 200),
    message: [f.company_name, f.job_title, ...custom].filter(Boolean).join("; ").slice(0, 500),
    channel: platform === "ig" || platform === "instagram" ? "instagram" : "facebook",
  };
}

const sign = (body, secret) => crypto.createHmac("sha256", "voltmira-meta-state:" + secret).update(body).digest("base64url");

/** The connect link's state: which person, of which workspace, until when; signed with the app secret. */
export function signState({ userId, companyId, nowMs }, secret) {
  if (!secret || !userId || !companyId) return null;
  const body = Buffer.from(JSON.stringify({ u: String(userId), c: String(companyId), e: Math.floor((nowMs + META_STATE_TTL_MS) / 1000), n: crypto.randomBytes(6).toString("base64url") })).toString("base64url");
  return body + "." + sign(body, secret);
}

/** The state read back: { userId, companyId } while it is genuine and fresh, else null. */
export function readState(state, nowMs, secret) {
  const [body, mac] = String(state || "").split(".");
  if (!body || !mac || !secret) return null;
  const want = Buffer.from(sign(body, secret)), got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!s || typeof s.u !== "string" || typeof s.c !== "string" || !(Number(s.e) * 1000 > nowMs)) return null;
    return { userId: s.u, companyId: s.c };
  } catch {
    return null;
  }
}

/** A Graph API error that will not pass by itself (the connection must be made again), against one worth retrying. */
export function graphErrorKind(err) {
  const code = Number(err?.code);
  if (code === 190 || code === 102 || code === 10 || code === 200 || (code >= 200 && code < 300)) return "auth";
  if (code === 100 || code === 803) return "gone";
  return "retry";
}
