// lib/my/paths.js: where My VoltMira lives, and the only places a sign-in may send a person afterwards.
//
// WHY /my. The installer app that already runs on this site owns /login, /dashboard and /settings (the proxy gates them with a different
// sign-in on a different database, and the installed home-screen app opens /dashboard). My VoltMira therefore lives under one prefix of its
// own, and every address in the code comes from here, so moving it is a change in this file and one folder.
//
//   /my                 the dashboard            /my/login           sign in or sign up (e-mail and password, since 2026-12-24)
//   /my/properties      my properties            /my/auth/confirm    the landing of the e-mailed link
//   /my/analyses        my analyses              /my/reports         my reports
//   /my/settings        account                  /my/password        a new password (from the e-mailed link, or settings)
//   /api/my/auth/google      starts "Continue with Google"; /api/my/auth/callback is where Google, through Supabase Auth, sends the person back
import { safeNext } from "../safeRedirect.js";

export const MY = "/my";
export const PATHS = {
  home: "/my",
  login: "/my/login",
  confirm: "/my/auth/confirm",
  properties: "/my/properties",
  newProperty: "/my/properties/new",
  analyses: "/my/analyses",
  reports: "/my/reports",
  settings: "/my/settings",
  password: "/my/password",
};
/** The sign-in routes a browser visits itself (the others are called by the pages' own scripts). */
export const AUTH_ROUTES = { googleStart: "/api/my/auth/google", googleBack: "/api/my/auth/callback" };
export const propertyPath = (id) => `/my/properties/${id}`;
export const editPropertyPath = (id) => `/my/properties/${id}/edit`;
export const analysisPath = (id) => `/my/analyses/${id}`;

export const isMyPath = (p) => p === "/my" || String(p).startsWith("/my/");
export const isMyApi = (p) => String(p).startsWith("/api/my/");
/** The pages that need no sign-in: the sign-in itself and the landing of its e-mailed link. */
export const isMyPublicPath = (p) => p === "/my/login" || p === "/my/auth/confirm";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** The destinations a sign-in may return to. Nothing else, ever: not another site, not an API, not the login page itself. */
const ALLOWED = new RegExp(`^/my(?:/(?:properties(?:/new|/${UUID}(?:/edit)?)?|analyses(?:/${UUID})?|reports|settings|password))?$`, "i");

/**
 * A caller-supplied "next" address, made safe: a path on this site that is one of the My VoltMira pages, without a query or a fragment.
 * Anything else (another host, a protocol-relative address, a backslash, an API, /my/login, an unknown path) becomes `fallback`.
 */
export function safeMyNext(raw, fallback = PATHS.home) {
  const same = safeNext(raw);
  if (!same) return fallback;
  const u = new URL(same, "https://site.invalid");
  return ALLOWED.test(u.pathname) ? u.pathname : fallback;
}

/** An id from a URL or a request body: a UUID in any case, returned in lower case, or null. */
export const cleanId = (raw) => (typeof raw === "string" && new RegExp(`^${UUID}$`, "i").test(raw) ? raw.toLowerCase() : null);
