// lib/my/http.js: what every My VoltMira route does to a request and a response, in one place so it cannot be forgotten in one of them.
//
//   - a response is never cached (no CDN, no browser, no shared proxy), never sniffed, and carries codes, never an error message;
//   - a request that changes something must come from this site (Origin / Sec-Fetch-Site), carry JSON, and be small;
//   - cookies the session library wants written are written, hardened, on the same response.
import { serializeCookie, hardened } from "./cookies.js";
import { readJsonBody, readText } from "../readBody.js";

const BASE = { "cache-control": "private, no-store, max-age=0", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow" };

/** The last value written for each cookie name, in a stable order. */
function lastWins(cookies) {
  const m = new Map();
  for (const c of cookies) m.set(c.name, c);
  return [...m.values()];
}

/** A JSON response with the session cookies the library asked for. `cookies`: [{ name, value, options }]. */
export function json(status, body, { cookies = [], env = process.env, headers = {} } = {}) {
  const h = new Headers({ ...BASE, "content-type": "application/json; charset=utf-8", ...headers });
  for (const c of lastWins(cookies)) h.append("set-cookie", serializeCookie(c.name, c.value, c.options && c.options.__plain ? c.options : { ...c.options, ...hardenedIfSession(c, env) }));
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: h });
}

/** A file to download (the offer report as a PDF) with the session cookies, never cached, never sniffed. */
export function file(status, bytes, { type, name, cookies = [], env = process.env } = {}) {
  const h = new Headers({ ...BASE, "content-type": type, "content-disposition": `attachment; filename="${String(name).replace(/[^\w.-]/g, "_")}"` });
  for (const c of lastWins(cookies)) h.append("set-cookie", serializeCookie(c.name, c.value, c.options && c.options.__plain ? c.options : { ...c.options, ...hardenedIfSession(c, env) }));
  return new Response(bytes, { status, headers: h });
}

// the flag cookie and the clearing of the flag are not HttpOnly (the static pages read them); every other cookie here is a session cookie
function hardenedIfSession(c, env) {
  if (c.name === "vm_my" || c.name === "voltmira_lang") return {};
  return hardened(c.options || {}, env);
}

/** A redirect (303 by default: a form POST becomes a GET of the next page) with cookies. */
export function redirect(location, { status = 303, cookies = [], env = process.env } = {}) {
  const h = new Headers({ ...BASE, location });
  for (const c of lastWins(cookies)) h.append("set-cookie", serializeCookie(c.name, c.value, { ...c.options, ...hardenedIfSession(c, env) }));
  return new Response(null, { status, headers: h });
}

/**
 * True when a state-changing request came from a page of this site. A cross-site form or fetch is refused even if a cookie rode along.
 * The browser's own fetch metadata (Sec-Fetch-Site, which a script cannot set) is the first word. The Origin header is the second, with one
 * exception that a real browser showed: a form posted from a page that sends no referrer (these pages say so) carries `Origin: null`, which
 * names no site at all, so then the fetch metadata alone decides; with neither a usable Origin nor same-origin metadata the request is refused.
 */
export function sameOrigin(req) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.get("origin");
  if (origin && origin !== "null") {
    try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
  }
  return site === "same-origin" || site === "none";
}

/** The JSON body of a request, or null when it is not JSON, not an object, or larger than `max` bytes. */
export async function readJson(req, max = 8 * 1024) {
  const type = String(req.headers.get("content-type") || "").toLowerCase();
  if (!type.startsWith("application/json")) return null;
  const got = await readJsonBody(req, max);
  if (!got.ok) return null;
  const v = got.value;
  return v && typeof v === "object" && !Array.isArray(v) ? v : null;
}

/** The fields of a small HTML form post, or null. */
export async function readForm(req, max = 4 * 1024) {
  const type = String(req.headers.get("content-type") || "").toLowerCase();
  if (!type.startsWith("application/x-www-form-urlencoded")) return null;
  const got = await readText(req, max);
  if (!got.ok) return null;
  return Object.fromEntries(new URLSearchParams(got.text));
}
