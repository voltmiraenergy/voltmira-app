// lib/my/gate.js: what the proxy does with a request for a My VoltMira PAGE. Pure, so it is tested without Next; proxy.js turns the answer into
// a NextResponse.
//
// The proxy is an optimistic check and the session's keeper, not the authorization:
//   - it sends a visitor with no session to the sign-in page, remembering (safely) where they were going;
//   - it keeps a live session alive: when the short-lived access token has run out it is renewed here, and the renewed cookies are put on the
//     response AND on the request, so the page rendered in this very request sees the new session instead of racing a second renewal;
//   - it never decides who someone is. Every page asks Supabase Auth (getUser) and every query runs as that person under row level security.
// The sign-in pages themselves, and the API routes (which authorize themselves, lib/my/api.js), pass through untouched.
import { isMyPath, isMyApi, isMyPublicPath, PATHS, safeMyNext } from "./paths.js";
import { myStatus } from "./env.js";
import { parseCookies, hasSessionCookie, clearingCookies, SESSION_COOKIE } from "./cookies.js";
import { createSessionClient } from "./client.js";

/** The Cookie header after the library's writes: a cookie it set replaces the old one, a cleared (empty or expired) one is dropped. */
export function applyCookies(jar, writes) {
  const m = new Map(jar.map((c) => [c.name, c.value]));
  for (const w of writes) {
    if (w.value === "" || (w.options && w.options.maxAge === 0)) m.delete(w.name); else m.set(w.name, w.value);
  }
  return [...m].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ");
}

/**
 * @param {{ path: string, cookieHeader: string|null, env?: object, create?: Function }} a
 * @returns {Promise<{ action: "pass" } | { action: "redirect", location: string, cookies: object[] } | { action: "pass", cookies: object[], forwardCookie: string }>}
 */
export async function gateMy({ path, cookieHeader, env = process.env, create }) {
  if (!isMyPath(path) || isMyApi(path) || isMyPublicPath(path)) return { action: "pass" };
  // a file (a stylesheet, a script, an image) is not a page: gating it would hand the browser a redirect to the sign-in page in place of the file
  if (/\.[A-Za-z0-9]{1,8}$/.test(path)) return { action: "pass" };
  const jar = parseCookies(cookieHeader);
  const next = safeMyNext(path, PATHS.home);
  const toLogin = (error, cookies = []) => ({
    action: "redirect", cookies,
    location: error ? `${PATHS.login}?error=${error}` : next === PATHS.home ? PATHS.login : `${PATHS.login}?next=${encodeURIComponent(next)}`,
  });
  if (!myStatus(env).available) return toLogin(null);
  if (!hasSessionCookie(jar)) return toLogin(null);
  try {
    const pending = [];
    const client = createSessionClient({ env, create, getAll: () => jar.map((c) => ({ ...c })), setAll: (list) => { for (const c of list) pending.push(c); } });
    const { data, error } = await client.auth.getSession();   // renews an access token that has run out; no network call otherwise
    if (error || !data || !data.session) return toLogin(null, clearingCookies(jar, env));
    if (!pending.length) return { action: "pass" };
    return { action: "pass", cookies: pending, forwardCookie: applyCookies(jar, pending) };
  } catch {
    return toLogin("unavailable");
  }
}

export { SESSION_COOKIE };
