// app/demo/route.js — starts a live demo of the REAL app.
//
// This used to serve app/_landing/demo.html, a standalone vanilla-JS replica of
// the dashboard. That replica had to be updated by hand for every feature and
// had fallen a long way behind (no Team page, no install checklist, no BOM, no
// follow-up strip). Now /demo provisions a real, disposable tenant and signs the
// visitor into it, so the demo IS the product — it can't drift.
//
// Three cases, in order:
//   already in a demo   -> reuse it (refreshing /demo must not spawn tenants),
//                          unless it was seeded before DEMO_SEED_DATE
//   signed in for real  -> interstitial; starting the demo would sign them out
//   signed out          -> seed a workspace and drop them on the dashboard
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabaseAdmin } from "../../lib/supabase.js";
import { createDemoWorkspace, DEMO_SEED_DATE, resolvePdfDemoDest, resolveProposalDemoDest, resolveEditorDemoDest, resolveWidgetDemoDest } from "../../lib/demoSeed.js";
import { isDemoEmail, isNonHumanAgent } from "../../lib/demo.js";
import { isRateLimited, clientIp } from "../../lib/ratelimit.js";
import { safeNext } from "../../lib/safeRedirect.js";
import { AUTH_COOKIE_MAX_AGE } from "../../lib/authCookie.js";

export const dynamic = "force-dynamic";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// This route builds its own createServerClient directly (not the shared
// supabaseServer() factory in lib/supabase.js, which sets its own maxAge but
// isn't used here), so the cookie lifetime (lib/authCookie.js) is set
// explicitly on it.

const LANGS = new Set(["en", "ro", "ru"]);

// One-hop deep links to specific, hard-to-address states — not real paths
// (safeNext() rejects each of these like any other non-"/" value, so they're
// compared by strict equality against these fixed literals, never
// attacker-influenced content) resolved server-side into the actual path for
// whichever tenant this visitor ends up in. A hardcoded path can't work for
// either of these: proposal codes are random per tenant by design
// (createProposal's codes are globally unique, so a shared literal would
// collide across concurrent demo sessions), and project ids are equally
// tenant-specific.
//   pdf-annex           -> the enriched proposal PDF (equipment datasheet,
//                          per-MPPT-input compliance matrix, backup-power
//                          callout, and — once a roof's been drawn — the
//                          real measured roof area/orientation)
//   proposal-demo       -> the SAME proposal, live/mobile (no ?print=1) — the
//                          real charts, the live self-audit sliders, the
//                          cash/monthly financing toggle; what the client
//                          actually opens on their phone, not the PDF
//   hybrid-demo         -> the same demo project's editor, to see the hybrid
//                          system-type UI (segmented Rețea/Hibrid control)
//   site-designer-demo  -> the SAME editor (Site Designer is a button on that
//                          page) — a separate, self-explanatory name since
//                          it's what this link is actually for; this project
//                          is the only seeded one with a resolved address, so
//                          the button is enabled with no typing first
//   widget-demo         -> the public quick-estimate widget for this tenant
const NEXT_RESOLVERS = {
  "pdf-annex": resolvePdfDemoDest,
  "proposal-demo": resolveProposalDemoDest,
  "hybrid-demo": resolveEditorDemoDest,
  "site-designer-demo": resolveEditorDemoDest,
  "widget-demo": resolveWidgetDemoDest,
};

function page(title, body, status = 200) {
  return new NextResponse(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | VoltMira Studio</title>
<style>
  :root{color-scheme:light dark}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F6F5F0;color:#142A21;
       font:16px/1.6 Inter,system-ui,sans-serif;padding:24px}
  @media (prefers-color-scheme:dark){body{background:#0F1310;color:#EEF1EA}}
  .box{max-width:460px;text-align:center}
  h1{font-size:22px;margin:0 0 10px;letter-spacing:-.01em}
  p{margin:0 0 22px;opacity:.72}
  a{display:inline-block;padding:12px 20px;border-radius:var(--btn-r,6px);text-decoration:none;font-weight:600;margin:0 5px}
  .go{background:#1E6B4E;color:#fff}
  .alt{border:1px solid rgba(128,128,128,.35);color:inherit}
</style>
<div class="box">${body}</div>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } }
  );
}

export async function GET(req) {
  if (!URL_ || !ANON || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return page("Demo unavailable",
      `<h1>The demo isn't available right now</h1><p>Come back in a few minutes.</p><a class="alt" href="/">Back to the site</a>`, 503);
  }

  // Crawlers and link previews never provision a tenant (see isNonHumanAgent).
  if (isNonHumanAgent(req.headers.get("user-agent"))) {
    return page("Live demo",
      `<h1>VoltMira live demo</h1><p>The demo opens a sample workspace with example clients, projects and proposals. Open this link in a browser to try it.</p><a class="go" href="/">Back to the site</a>`);
  }

  const url = new URL(req.url);
  const lang = LANGS.has(url.searchParams.get("lang")) ? url.searchParams.get("lang") : "ro";
  const nextParam = url.searchParams.get("next");
  let dest = new URL(safeNext(nextParam) || "/dashboard", req.url);

  // ---- is someone already signed in here? ----------------------------
  // Read-only client: we only need getUser(), and we must NOT write auth
  // cookies until we've decided to actually start a demo.
  const probe = createServerClient(URL_, ANON, {
    cookies: { getAll: () => req.cookies.getAll(), setAll: () => {} },
  });
  const { data: { user } } = await probe.auth.getUser();

  if (user && isDemoEmail(user.email)) {
    // Already inside a demo tenant — reuse it. This is what stops a refresh (or
    // a second click on the demo link) from provisioning another workspace.
    // A demo from before the seed data last changed is not reused: the visitor
    // would keep seeing the old sample (a demo in euros from before the Moldova
    // launch, say). They get a fresh one below; the old tenant is left to the
    // nightly clean-up (api/cron/reap-demo).
    if (Date.parse(user.created_at || 0) >= Date.parse(DEMO_SEED_DATE)) {
      if (NEXT_RESOLVERS[nextParam]) {
        const resolved = await NEXT_RESOLVERS[nextParam](user.id);
        if (resolved) dest = new URL(resolved, req.url);
      }
      return NextResponse.redirect(dest);
    }
  } else if (user) {
    // A real account. Signing in as the demo owner would replace their session
    // and quietly log them out of their own workspace, so make it a choice.
    if (!url.searchParams.get("confirm")) {
      // Carry the intended destination through the confirmation click too —
      // otherwise a `next=` deep link silently drops to /dashboard the moment
      // this interstitial is in the way. A known NEXT_RESOLVERS sentinel is
      // carried through as-is (safeNext would reject it, same as it rejects
      // any non-"/" value) since it's a fixed literal, not attacker-influenced
      // content.
      const nextQ = NEXT_RESOLVERS[nextParam] ? nextParam : safeNext(nextParam);
      const confirmHref = `/demo?confirm=1&lang=${lang}${nextQ ? `&next=${encodeURIComponent(nextQ)}` : ""}`;
      return page("Start the demo",
        `<h1>You're signed in to your own workspace</h1>
         <p>Starting the demo signs you out of it. You can sign back in straight after, or open the demo in a private window to keep both.</p>
         <a class="go" href="${confirmHref}">Start the demo anyway</a>
         <a class="alt" href="/dashboard">Back to my dashboard</a>`);
    }
  }

  // ---- provisioning is expensive: rate-limit it ----------------------
  // Creating a tenant means 4 auth users plus ~60 rows. Cheap enough for a real
  // visitor, worth capping against a crawler or someone hammering the link.
  // Not on a developer's own machine: there every browser check and every seed change asks for a fresh one.
  if (process.env.NODE_ENV === "production" && await isRateLimited(`demo:${clientIp(req)}`, 6, 60 * 60 * 1000)) {
    return page("Demo limit reached",
      `<h1>Too many demo workspaces from here</h1><p>Try again in an hour, or get in touch and we'll walk you through it live.</p><a class="alt" href="/">Back to the site</a>`, 429);
  }

  let creds;
  try {
    creds = await createDemoWorkspace(lang);
  } catch (e) {
    console.error("[demo] seed failed:", e?.message || e);
    return page("Demo unavailable",
      `<h1>Couldn't start the demo</h1><p>Something went wrong setting up the sample workspace. Please try again.</p><a class="alt" href="/">Back to the site</a>`, 500);
  }

  // ---- sign the visitor in --------------------------------------------
  // NOT signInWithPassword: Supabase Auth's project-level CAPTCHA protection
  // (turned on the day the real /login form got a Turnstile widget — see
  // app/login/LoginForm.jsx) gates that call, and a server route has no
  // browser to solve a challenge in, so every demo login 500'd from that day
  // on.
  //
  // Also NOT a browser redirect through generateLink()'s own action_link:
  // verified live that this project hands back magiclink/recovery tokens as a
  // URL FRAGMENT (#access_token=…), never a PKCE ?code=, so a redirect to
  // Supabase's verify endpoint lands back on /login with a fragment nothing
  // reads — no server route can see a fragment at all (browsers never send it
  // in a request), and this app's client never expected to parse one there.
  //
  // The robust fix: do the whole exchange server-side, right here.
  // admin.auth.admin.generateLink() (service-role, the SAME non-captcha admin
  // API app/api/team/route.js already uses for invites) hands back a
  // hashed_token; sb.auth.verifyOtp() redeems it for a real session on the
  // SAME cookie-bound client signInWithPassword used to use, so the Set-Cookie
  // headers ride the redirect exactly as before — just a different, non-
  // captcha-gated way of proving who's signing in.
  if (NEXT_RESOLVERS[nextParam]) {
    const resolved = await NEXT_RESOLVERS[nextParam](creds.id);
    if (resolved) dest = new URL(resolved, req.url);
  }
  const admin = supabaseAdmin();
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "recovery", email: creds.email,
  });
  const tokenHash = linkData?.properties?.hashed_token;
  if (linkErr || !tokenHash) {
    console.error("[demo] link generation failed:", linkErr?.message);
    return page("Demo unavailable",
      `<h1>Couldn't start the demo</h1><p>The workspace was created but sign-in failed. Please try again.</p><a class="alt" href="/">Back to the site</a>`, 500);
  }

  const res = NextResponse.redirect(dest);
  const sb = createServerClient(URL_, ANON, {
    cookieOptions: { maxAge: AUTH_COOKIE_MAX_AGE },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
    },
  });
  const { error: verifyErr } = await sb.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
  if (verifyErr) {
    console.error("[demo] sign-in failed:", verifyErr.message);
    return page("Demo unavailable",
      `<h1>Couldn't start the demo</h1><p>The workspace was created but sign-in failed. Please try again.</p><a class="alt" href="/">Back to the site</a>`, 500);
  }
  return res;
}
