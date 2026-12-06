// lib/my/cookies.js: the cookies of My VoltMira, how they are read from a request and written to a response.
//
//   vm-my-auth   the signed-in session (Supabase Auth's tokens, chunked when long). HttpOnly: no script on any page can read it, and the browser
//                never talks to the database at all, so nothing needs to. Its own name keeps it apart from the installer app's sb-<ref>-auth-token.
//   vm_my        "1" while signed in. NOT a credential and carrying no identity: it only lets the static pages (the homepage, /verify) show
//                "My VoltMira" instead of "Sign in" without asking the server on every visit. Forging it changes one link label and nothing else.
//   voltmira_lang  the language choice the site already remembers (lib/my/lang.js).
export const SESSION_COOKIE = "vm-my-auth";
export const FLAG_COOKIE = "vm_my";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;   // 30 days, renewed while the workspace is in use (the proxy refreshes the session)

/** Options for the session cookie. Secure in production; HttpOnly always; SameSite=Lax so a link from an e-mail still arrives signed in. */
export function sessionCookieOptions(env = process.env) {
  return { name: SESSION_COOKIE, path: "/", sameSite: "lax", secure: env.NODE_ENV === "production", httpOnly: true, maxAge: SESSION_MAX_AGE };
}

/** Whatever options a library asks for, with the security flags this site requires put back on top. */
export function hardened(options = {}, env = process.env) {
  return { ...options, path: "/", sameSite: "lax", httpOnly: true, secure: env.NODE_ENV === "production" };
}

/** "a=1; b=2" to [{ name, value }], values percent-decoded. A malformed pair is skipped, never thrown. */
export function parseCookies(header) {
  const out = [];
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    let value = part.slice(i + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) value = value.slice(1, -1);
    try { value = decodeURIComponent(value); } catch { /* keep the raw text */ }
    if (name) out.push({ name, value });
  }
  return out;
}

const SAMESITE = { lax: "Lax", strict: "Strict", none: "None" };

/** One Set-Cookie header value. maxAge is in seconds; maxAge 0 (or a past expires) deletes the cookie. */
export function serializeCookie(name, value, o = {}) {
  if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(name)) throw new Error("bad_cookie_name");
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${o.path || "/"}`);
  if (o.domain) parts.push(`Domain=${o.domain}`);
  if (Number.isFinite(o.maxAge)) parts.push(`Max-Age=${Math.max(0, Math.floor(o.maxAge))}`);
  if (o.expires instanceof Date) parts.push(`Expires=${o.expires.toUTCString()}`);
  if (o.httpOnly) parts.push("HttpOnly");
  if (o.secure) parts.push("Secure");
  const ss = SAMESITE[String(o.sameSite === true ? "strict" : o.sameSite || "lax").toLowerCase()];
  if (ss) parts.push(`SameSite=${ss}`);
  return parts.join("; ");
}

/** True when a request carries a session cookie (or the first chunk of one). It says nothing about whether the session is valid. */
export const hasSessionCookie = (cookies) => cookies.some((c) => c.name === SESSION_COOKIE || c.name.startsWith(SESSION_COOKIE + "."));

/** The cookies that sign a person out of this device: the session and every chunk of it, and the flag. */
export function clearingCookies(cookies, env = process.env) {
  const out = cookies
    .filter((c) => c.name === SESSION_COOKIE || c.name.startsWith(SESSION_COOKIE + "."))
    .map((c) => ({ name: c.name, value: "", options: { ...hardened({}, env), maxAge: 0 } }));
  out.push({ name: FLAG_COOKIE, value: "", options: { path: "/", sameSite: "lax", secure: env.NODE_ENV === "production", maxAge: 0 } });
  return out;
}

/** The flag cookie that tells the static pages a person is signed in. */
export const flagCookie = (env = process.env) => ({ name: FLAG_COOKIE, value: "1", options: { path: "/", sameSite: "lax", secure: env.NODE_ENV === "production", maxAge: SESSION_MAX_AGE } });
