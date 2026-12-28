import { withSentryConfig } from "@sentry/nextjs/config";
import { CHROMIUM_ROUTES, WORDED_ROUTES, traceKey } from "./lib/pdfRoutes.mjs";

/** @type {import('next').NextConfig} */

// The Content-Security-Policy is not set here. It is built in lib/csp.js and
// sent by proxy.js (a fresh nonce per page) and by lib/landing.js (the
// homepage, by hash). A second policy here would be enforced as well, and the
// stricter of the two would win, so there is exactly one sender per response.

// Pages that must never appear in search results. Sent as a HEADER rather than
// a robots.txt Disallow on purpose: Disallow stops the crawl, which means the
// crawler never sees a noindex directive, and a URL discovered elsewhere can
// stay indexed as a bare listing. noindex has to be served to be obeyed.
const noIndexHeaders = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const commonHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];
// Everything except /widget: block framing entirely.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  ...commonHeaders,
];
// /widget: no X-Frame-Options (legacy header can't say "any"); its policy
// (proxy.js) allows framing.
const widgetHeaders = [...commonHeaders];

const nextConfig = {
  transpilePackages: ["@voltmira/engine"],
  // Don't advertise the framework/version in a response header (fingerprinting).
  poweredByHeader: false,
  // The round "N" button Next.js shows in `next dev` sat on top of the phone
  // navigation. Errors still open the dev overlay; production never had it.
  devIndicators: false,
  // The homepage route reads app/_landing/*.html with fs at runtime; make sure
  // Vercel's file tracer bundles it into the serverless function.
  outputFileTracingIncludes: {
    "/": ["./app/_landing/**"],
    "/ro": ["./app/_landing/**"],
    "/ru": ["./app/_landing/**"],
    // the v17 demo (Batch 6)
    "/preview": ["./app/_landing/**"],
    "/en/preview": ["./app/_landing/**"],
    "/ru/preview": ["./app/_landing/**"],
    // My VoltMira words the Verify results of a saved analysis from the verify page's own text (lib/my/verifyStrings.js reads
    // app/_landing/verify.html with fs), so every My VoltMira page that does so must have that file in its function. The keys are globs
    // and a dynamic segment is written "*" (see below): one key for each depth of the workspace.
    "/my": ["./app/_landing/verify.html"],
    "/my/*": ["./app/_landing/verify.html"],
    "/my/*/*": ["./app/_landing/verify.html"],
    "/my/*/*/*": ["./app/_landing/verify.html"],
    // the picture a chat app shows for an offer link (app/p/[code]/opengraph-image.jsx) is set in these two fonts
    "/p/*/opengraph-image*": ["./assets/fonts/og/**"],
    "/p/*/opengraph-image*/**": ["./assets/fonts/og/**"],
    // Every route that launches Chromium needs its binary, which ships brotli-
    // compressed inside the package's bin/ directory. Nothing imports those
    // files, so the tracer has no reason to keep them and a function deploys
    // without them ("The input directory .../bin does not exist"): on Vercel
    // that route then answers {"error":"pdf_failed"}, while a local run works
    // (it uses the installed browser). The list is in lib/pdfRoutes.mjs;
    // lib/pdfRoutes.test.js fails if a route that renders a PDF is missing.
    //
    // The keys are globs, and the Turbopack build does not match a dynamic
    // segment written as "[code]": the old key "/api/proposal/[code]/pdf"
    // silently matched nothing, so even the proposal PDF shipped without the
    // binary. Each dynamic segment is written as "*" instead (checked against
    // .next/server/app/**/route.js.nft.json after a build).
    //
    // The consumer offer report is worded on the server from the offer check's own text (lib/verifyWords.js reads app/_landing/verify.html
    // with fs), so that file goes with it as well.
    ...Object.fromEntries(CHROMIUM_ROUTES.map((r) => [traceKey(r), ["./node_modules/@sparticuz/chromium/bin/**", ...(WORDED_ROUTES.includes(r) ? ["./app/_landing/verify.html"] : [])]])),
  },
  // Leave these two unbundled: the bundler relocates the package and then
  // chromium can no longer find its own binary relative to __dirname.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  async headers() {
    return [
      // /widget is embeddable — give it the framing-friendly header set.
      // It is also meaningless as a search result, so keep it out of the index.
      { source: "/widget", headers: [...widgetHeaders, ...noIndexHeaders] },
      { source: "/widget/:path*", headers: [...widgetHeaders, ...noIndexHeaders] },
      // an installer's estimate page: embeddable the same way, and found through the installer's own site
      { source: "/estimate/:path*", headers: [...widgetHeaders, ...noIndexHeaders] },

      // Client proposals carry a homeowner's NAME, ADDRESS, CONSUMPTION and
      // PRICE. They were fully indexable: no metadata, no noindex, HTTP 200 to
      // any crawler. Indexing one is a GDPR exposure and the exact opposite of
      // what a trust-based product should do with a client's data.
      { source: "/p/:path*", headers: noIndexHeaders },
      // a client's recommendation page: their first name and locality
      { source: "/r/:path*", headers: noIndexHeaders },
      // a lender's portal link: applicants' names and phones
      { source: "/l/:path*", headers: noIndexHeaders },
      // a bank's deal room link: a private plant's figures and documents (its
      // pages also send no referrer, so the link never leaves in a Referer header)
      { source: "/d/:path*", headers: noIndexHeaders },

      // Auth surfaces and the signed-in app: thin, duplicate, or private.
      { source: "/login", headers: noIndexHeaders },
      // the v17 demo: a preview of the homepage, never indexed
      { source: "/preview", headers: noIndexHeaders },
      { source: "/:lang(en|ru)/preview", headers: noIndexHeaders },
      { source: "/reset-password", headers: noIndexHeaders },
      { source: "/dashboard/:path*", headers: noIndexHeaders },
      { source: "/projects/:path*", headers: noIndexHeaders },
      { source: "/leads/:path*", headers: noIndexHeaders },
      { source: "/activity/:path*", headers: noIndexHeaders },
      { source: "/catalog/:path*", headers: noIndexHeaders },
      { source: "/team/:path*", headers: noIndexHeaders },
      { source: "/settings/:path*", headers: noIndexHeaders },
      { source: "/profile/:path*", headers: noIndexHeaders },
      { source: "/guide/:path*", headers: noIndexHeaders },
      { source: "/studio/:path*", headers: noIndexHeaders },
      { source: "/documents/:path*", headers: noIndexHeaders },
      { source: "/traction/:path*", headers: noIndexHeaders },
      { source: "/portfolios/:path*", headers: noIndexHeaders },
      { source: "/energy/:path*", headers: noIndexHeaders },
      { source: "/admin/:path*", headers: noIndexHeaders },
      { source: "/auth/:path*", headers: noIndexHeaders },
      // My VoltMira: a person's own e-mail address, properties and saved analyses. Never indexed, never cached by anything that could share it
      // (the proxy sets the same on every response; this is the second, static, line of defence), and an e-mailed sign-in link sends no referrer.
      { source: "/my/:path*", headers: [...noIndexHeaders, { key: "Cache-Control", value: "private, no-store, max-age=0" }] },
      { source: "/my", headers: [...noIndexHeaders, { key: "Cache-Control", value: "private, no-store, max-age=0" }] },
      { source: "/api/my/:path*", headers: [...noIndexHeaders, { key: "Cache-Control", value: "private, no-store, max-age=0" }] },
      // /demo used to be a robots.txt Disallow, which Search Console reports as
      // "Blocked by robots.txt" for every page that links to it. It is now
      // crawlable but served noindex, and app/demo/route.js answers known
      // crawlers with a plain page instead of provisioning a workspace.
      { source: "/demo", headers: noIndexHeaders },
      // Preview and project URLs on *.vercel.app serve the same pages as
      // voltmira.com. The canonical tags already point at voltmira.com; this
      // keeps those hosts out of the index outright.
      { source: "/:path*", has: [{ type: "host", value: "(?<vhost>.+)\\.vercel\\.app" }], headers: noIndexHeaders },
      // Everything else (the negative lookahead keeps /widget from also matching
      // here and inheriting X-Frame-Options: DENY).
      { source: "/((?!widget|estimate/).*)", headers: securityHeaders },
    ];
  },
  async rewrites() {
    // Serve the RFC 9116 security.txt at its well-known path.
    return [{ source: "/.well-known/security.txt", destination: "/api/security-txt" }];
  },
  async redirects() {
    return [
      // Canonicalize www → apex with a permanent 308 (preserves method + body).
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.voltmira.com" }],
        destination: "https://voltmira.com/:path*",
        permanent: true,
      },
      // URLs Google still requests from older versions of the site. Each one
      // used to answer 404 or bounce through /login; now each lands on the page
      // that replaced it.
      { source: "/index.html", destination: "/", permanent: true },
      // Ukrainian was removed from the whole site on 2026-12-06 (the user): its old addresses open the Romanian homepage
      { source: "/uk", destination: "/", permanent: true },
      { source: "/uk/:path*", destination: "/", permanent: true },
      { source: "/pricing", destination: "/#pricing", permanent: true },
      // The referral programme was retired; its page now only bounced to /login.
      { source: "/refer", destination: "/", permanent: true },
      { source: "/refer/:path*", destination: "/", permanent: true },
      // The Studio offer preview was retired — building an offer now happens on
      // the real project, which carries everything the preview had. Temporary
      // (307) rather than permanent so a bookmark isn't cached forever against
      // a path we may reuse.
      { source: "/studio/quote", destination: "/projects", permanent: false },
      // Survey/Annex/Schedule were retired as standalone pages — their real
      // logic now lives as steps inside the per-job Configuration Workspace
      // (app/(app)/studio/jobs/[id]/configure), so a job's roof pitch,
      // equipment and paperwork state stop having two disagreeing copies.
      // These have no job-id context of their own. Since 2026-12-26 the visit
      // and the annex live in the offer itself, and the crews' week in Lucrări. /studio/monitoring
      // is live again as the fleet view; it reads the workspace's own readings.
      { source: "/studio/survey", destination: "/projects", permanent: false },
      { source: "/studio/annex", destination: "/projects", permanent: false },
      { source: "/studio/schedule", destination: "/jobs?view=week", permanent: false },
      // My VoltMira lives under /my because /login, /dashboard and /settings belong to the installer app. These three names are free, and a link
      // written from the product brief ("My Properties", "My Analyses", "My Reports") lands on the right page (a sign-in first, if needed).
      { source: "/properties", destination: "/my/properties", permanent: false },
      { source: "/analyses", destination: "/my/analyses", permanent: false },
      { source: "/reports", destination: "/my/reports", permanent: false },
    ];
  },
};

// Sentry's webpack plugin only actually DOES anything (uploads source maps,
// creates a release) when SENTRY_AUTH_TOKEN is set — every option below is
// safe with no Sentry account at all: the plugin just skips its extra work
// and the build proceeds exactly as it did before this was added. The
// runtime SDK (instrumentation.js, sentry.*.config.js) is separately inert
// with no NEXT_PUBLIC_SENTRY_DSN — see their own comments.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
});
