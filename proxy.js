// proxy.js (Next 16's name for middleware.js) — refresh the Supabase session,
// gate the app, keep /p/* public, and send the Content-Security-Policy
// (lib/csp.js): a fresh nonce for every page, which Next reads from the
// request and puts on its own scripts.
import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { aiOn, isAiPath } from "./lib/featureFlags.js";
import { buildCsp, makeNonce, scriptHash } from "./lib/csp.js";
import { APP_INLINE_SCRIPTS } from "./lib/inlineScripts.js";
import { AUTH_COOKIE_MAX_AGE } from "./lib/authCookie.js";
import { gateMy } from "./lib/my/gate.js";
import { isMyPath, isMyApi } from "./lib/my/paths.js";
import { allPagePaths, PREVIEW_PATHS } from "./lib/sitePaths.js";

// The public site lives on voltmira.com only. app.voltmira.com serves the same
// Next app (it is where email links point), so without this its copies of the
// marketing and legal pages compete with the real ones in Google's index.
const SITE = "https://voltmira.com";
// every public page of the marketing site, in its languages (lib/sitePaths.js): the homepage, /discover, /verify, /sun, /insights, /faq, /methodology
const SITE_PAGES = allPagePaths();
// the v17 demo (lib/sitePaths.js PREVIEW_PATHS) is public and carries its own policy, like the homepage
const PREVIEW_PAGES = Object.values(PREVIEW_PATHS);
const PUBLIC_PAGES = new Set(["/", "/en", "/ro", "/ru", "/uk", "/verify", "/en/verify", "/ru/verify", ...SITE_PAGES, ...PREVIEW_PAGES, "/privacy", "/terms", "/refunds", "/cookies", "/credits"]);
const LANG_PATH = { ro: "/", en: "/en", ru: "/ru", uk: "/uk" };
// An old link to Discover with a property chosen in My VoltMira pointed at the homepage, where the tool used to be: it opens the tool where it is now.
const DISCOVER_FROM_HOME = { "/": "/discover", "/ro": "/discover", "/en": "/en/discover", "/ru": "/ru/discover", "/uk": "/en/discover" };
// The homepage, /discover, /sun, /insights, /faq, /methodology and the /verify tool are built once and served from the CDN, so each carries its own
// policy (lib/landing.js and lib/sitePages.js by hash, lib/toolPage.js the tool policy); a nonce here would not match their scripts.
const LANDING = new Set(["/", "/en", "/ro", "/ru", "/uk", "/verify", "/en/verify", "/ru/verify", ...SITE_PAGES, ...PREVIEW_PAGES]);
const DEV = process.env.NODE_ENV !== "production";

// The hashes of the app's own inline scripts, worked out once per server.
let appHashes = null;
const hashesOnce = () => (appHashes ||= Promise.all(APP_INLINE_SCRIPTS.map(scriptHash)));

/** The policy for this path, and the nonce it carries ("" for the homepage, which sends its own). */
async function policyFor(path) {
  if (LANDING.has(path)) return { csp: "", nonce: null };
  // route handlers (API, the demo door) render no Next page: no nonce to hand out
  const page = !path.startsWith("/api/") && path !== "/demo";
  const nonce = page ? makeNonce() : null;
  // the lead widget and an installer's estimate page are made to sit in an <iframe> on the installer's own site
  const frameAncestors = path === "/widget" || path.startsWith("/widget/") || path.startsWith("/estimate/") ? "*" : "'none'";
  return { csp: buildCsp({ nonce, hashes: await hashesOnce(), dev: DEV, frameAncestors }), nonce };
}

export async function proxy(req) {
  const path = req.nextUrl.pathname;
  const host = (req.headers.get("host") || "").toLowerCase();

  const { csp, nonce } = await policyFor(path);
  const reqHeaders = new Headers(req.headers);
  if (csp) reqHeaders.set("content-security-policy", csp);
  if (nonce) reqHeaders.set("x-nonce", nonce);
  const withCsp = (r) => { if (csp) r.headers.set("Content-Security-Policy", csp); return r; };
  const res = withCsp(NextResponse.next({ request: { headers: reqHeaders } }));

  // AI and widgets are hidden until NEXT_PUBLIC_VOLTMIRA_AI=on (lib/featureFlags.js):
  // their pages and routes answer a plain 404, as if they did not exist.
  if (!aiOn() && isAiPath(path)) {
    return path.startsWith("/api/")
      ? NextResponse.json({ error: "not_found" }, { status: 404 })
      : withCsp(NextResponse.rewrite(new URL("/_not-found", req.url), { status: 404, request: { headers: reqHeaders } }));
  }

  if (PUBLIC_PAGES.has(path)) {
    // Old homepage URLs: each language was once /?lang=xx. Google still has
    // them on file, and they answered 200 with the English page.
    const lang = req.nextUrl.searchParams.get("lang");
    if (path === "/" && lang) {
      const url = req.nextUrl.clone();
      url.pathname = LANG_PATH[lang] || "/";
      url.search = "";
      return NextResponse.redirect(url, 301);
    }
    const property = req.nextUrl.searchParams.get("property");
    if (property && DISCOVER_FROM_HOME[path]) {
      const url = req.nextUrl.clone();
      url.pathname = DISCOVER_FROM_HOME[path];
      return NextResponse.redirect(url, 307);       // temporary: the address carries one person's property id
    }
    if (host === "app.voltmira.com") {
      return NextResponse.redirect(SITE + path, 301);
    }
    return res;
  }

  // My VoltMira (lib/my): the consumer workspace, with its own sign-in on its own database. The installer app's gate below never sees these
  // paths. The pages need a session (lib/my/gate.js); the API routes authorize themselves. Nothing here is ever cached or indexed.
  if (isMyPath(path) || isMyApi(path)) {
    const private_ = (r) => { r.headers.set("Cache-Control", "private, no-store, max-age=0"); r.headers.set("X-Robots-Tag", "noindex, nofollow"); return r; };
    const g = await gateMy({ path, cookieHeader: req.headers.get("cookie") });
    if (g.action === "redirect") {
      const r = private_(NextResponse.redirect(new URL(g.location, req.url)));
      for (const c of g.cookies || []) r.cookies.set(c.name, c.value, c.options);
      return r;
    }
    let out = res;
    if (g.forwardCookie != null) {
      // the session was renewed in this request: the page rendered next must see the new cookies, not the old ones
      reqHeaders.set("cookie", g.forwardCookie);
      out = withCsp(NextResponse.next({ request: { headers: reqHeaders } }));
    }
    for (const c of g.cookies || []) out.cookies.set(c.name, c.value, c.options);
    return private_(out);
  }

  // Only the signed-in app surfaces require a session. Everything else — public
  // marketing/legal pages, /login, /p/* proposals, the /widget embed, API routes
  // (which authorize themselves), AND genuinely unknown URLs — falls through to
  // Next. That last part matters: an unknown path now renders the branded 404
  // (app/not-found.jsx) instead of bouncing to /login, so stale links and
  // crawlers get a real 404 rather than a 307 redirect.
  const isProtected = path.startsWith("/dashboard") || path.startsWith("/projects")
    || path.startsWith("/settings") || path.startsWith("/team") || path.startsWith("/leads")
    || path.startsWith("/guide") || path.startsWith("/catalog") || path.startsWith("/profile")
    || path.startsWith("/activity") || path.startsWith("/documents")
    || path.startsWith("/studio") || path.startsWith("/traction") || path.startsWith("/portfolios")
    || path.startsWith("/energy") || path.startsWith("/admin") || path.startsWith("/offer-preview");

  if (!isProtected) return res;

  // If Supabase isn't configured yet (fresh deploy without env vars), don't
  // crash the whole site: send protected routes to /login.
  const url_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url_ || !anon) {
    const url = req.nextUrl.clone(); url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  const supabase = createServerClient(url_, anon, {
    // Persistent auth cookies (30 days, lib/authCookie.js) so users stay signed
    // in across restarts; getSession() below refreshes the token as needed.
    cookieOptions: { maxAge: AUTH_COOKIE_MAX_AGE },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) =>
        res.cookies.set(name, value, options)),
    },
  });
  // getSession() reads/refreshes the token from the cookie WITHOUT a network
  // round-trip to the auth server (getUser() makes one on every request). This
  // runs on every navigation, so that hop was pure per-click latency. Security
  // is unaffected: this only gates routing — the server components still call
  // getUser() (validated) for data, and the database enforces RLS regardless.
  const { data: { session } } = await supabase.auth.getSession();

  if (!session) {
    const url = req.nextUrl.clone(); url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots\\.txt|sitemap\\.xml|.*\\.(?:png|jpg|svg|ico|txt|xml)).*)"],
};
