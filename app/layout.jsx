import { Analytics } from "@vercel/analytics/next";
import { connection } from "next/server";
import ThemeScript from "../components/ThemeScript.jsx";
import AppNavBar from "../components/AppNavBar.jsx";
import BootSplash from "../components/BootSplash.jsx";

// iPhone portrait screens (css width, css height, pixel ratio) with a launch picture in public/splash
const SPLASH = [[430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2], [414, 736, 3], [360, 780, 3]];

export const metadata = {
  // Resolves every relative canonical and og:image to the public site, so the
  // same page reached on app.voltmira.com or *.vercel.app still names
  // voltmira.com as the copy to index.
  metadataBase: new URL("https://voltmira.com"),
  title: "VoltMira Studio: solar quotes your clients can fact-check",
  // no "free" here (2026-12-06): this line is what a chat app shows under any page that has none of its own
  description: "Solar offers with real sun data, an honest payback range and a clear price.",
  appleWebApp: {
    capable: true, statusBarStyle: "default", title: "VoltMira",
    // the iPhone's own launch picture while the installed app starts: the same screen components/BootSplash.jsx
    // then animates, so the launch flows straight into it (public/splash, one per iPhone screen size)
    startupImage: SPLASH.map(([w, h, r]) => ({
      url: `/splash/iphone-${w * r}x${h * r}.png`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)`,
    })),
  },
};

// viewportFit:"cover" is the actual fix for the bottom-tab-bar/safe-area
// issue: without it, env(safe-area-inset-bottom) is always 0 (the OS quietly
// keeps the page above the home-indicator strip for you, so there's nothing
// to inset for) — but a Home Screen icon opened without appleWebApp above
// still runs inside Safari's own minimal-UI chrome, which can visually
// collide with a fixed bottom bar as it shows/hides on scroll. Both changes
// together make it a true standalone app (no Safari chrome to collide with)
// AND give the CSS a real inset value to push its own bottom nav clear of the
// home indicator. Existing bookmarks need to be re-added to the Home Screen
// to pick up standalone mode — this can't retrofit an icon someone already added.
export const viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
};

// App-wide theme tokens. The authenticated app (sidebar + pages) reads these via
// var(--app-*); light is the default, html[data-theme="dark"] flips them. The
// choice is shared with the landing page through the same localStorage key
// ("voltmira_theme"), so a visitor's preference carries across the whole site.
const THEME_VARS = `
  :root{
    --app-bg:#FFFFFF; --app-surface:#FFFFFF; --app-text:#10281D;
    --app-muted:#5A675F; --app-line:#E4E0D4; --app-brand:#123324;
    --app-ok:#1E6B4E; --app-ok-tint:#E4EFE9;
    --app-warn-ink:#8A5A0F; --app-warn-tint:#FBF0DD;
    --app-bad:#A8432E; --app-bad-tint:#F7E6E1;
    --logo-plate:transparent;
  }
  html{color-scheme:light}
  html[data-theme="dark"]{
    color-scheme:dark;
    --app-bg:#0B1510; --app-surface:#101C16; --app-text:#EDF2EC;
    --app-muted:#93A399; --app-line:#22332A; --app-brand:#08100C;
    --app-ok:#4FB584; --app-ok-tint:rgba(79,181,132,.16);
    --app-warn-ink:#F2B85F; --app-warn-tint:rgba(232,155,45,.14);
    --app-bad:#E0725A; --app-bad-tint:rgba(196,84,59,.18);
    --logo-plate:transparent;
  }
  body{background:var(--app-bg);transition:background .2s}

  /* per-navigation page entrance (see app/(app)/template.jsx) */
  @keyframes vm-page-in{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
  .page-enter{animation:vm-page-in .26s cubic-bezier(.22,.9,.28,1) both}
  @media (prefers-reduced-motion: reduce){.page-enter{animation:none}}

  /* ---- authenticated app shell (responsive) ---- */
  .app-shell{display:grid;grid-template-columns:220px 1fr;min-height:100vh;font-family:'Inter',system-ui,sans-serif}
  .app-side{background:var(--app-brand);color:#fff;padding:22px 14px;display:flex;flex-direction:column;position:sticky;top:0;height:100vh}
  .app-main{background:var(--app-bg);color:var(--app-text);min-width:0}
  .app-nav{display:grid;gap:4px}
  .app-navlink{color:rgba(255,255,255,.72);text-decoration:none;padding:10px 12px;border-radius:var(--btn-r,6px);
    font-size:14px;font-weight:500;transition:background .15s,color .15s;display:block;white-space:nowrap}
  .app-navlink:hover{background:rgba(255,255,255,.08);color:#fff}
  .app-navlink.active{background:rgba(255,255,255,.12);color:#fff}
  /* two-column page grids that collapse on small screens */
  .editor-grid{display:grid;grid-template-columns:minmax(280px,360px) 1fr;gap:18px;align-items:start}
  .app-cols2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
  @media (max-width:860px){
    .editor-grid,.app-cols2{grid-template-columns:1fr}
  }
  .status-pill{display:inline-block;padding:3px 9px;border-radius:0;font-size:12.5px;
    font-weight:600;white-space:nowrap}

  @media (max-width:760px){
    .app-shell{grid-template-columns:1fr}
    .app-side{position:sticky;top:0;height:auto;flex-direction:row;align-items:center;gap:8px;
      padding:9px 12px;flex-wrap:wrap;z-index:40}
    .app-brand-row{padding:0 4px 0 6px!important;margin-right:auto}
    .app-nav{display:flex;gap:4px}
    .app-navlink{padding:8px 11px;font-size:13.5px}
    .app-side-foot{margin-top:0!important;padding:0!important;display:flex;align-items:center;gap:10px;
      order:3;flex-basis:100%;border-top:1px solid rgba(255,255,255,.12);padding-top:8px!important;margin-top:4px!important}
    .app-side-foot .foot-co,.app-side-foot .foot-plan{display:none}
  }

  /* ---- phones and tablets: the tool is used mostly on a phone ---- */
  @media (max-width:760px),(pointer:coarse){
    /* iOS Safari zooms the whole page into any field under 16px the moment it
       is tapped, and the installer then has to pinch back out after every
       entry. 16px is the threshold; !important because many fields set their
       size inline. Checkboxes, radios and sliders have no text to zoom to. */
    input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([type=button]):not([type=submit]):not([type=hidden]),
    select,textarea{font-size:16px!important}
    /* Small text links keep their look; an invisible halo makes them a
       finger-sized target (about 40px tall) without moving anything. */
    .demo-cta,.sample-cta,.app .dx-link,.lg-back,.lg-foot-in a{position:relative}
    .demo-cta::after,.sample-cta::after,.app .dx-link::after,.lg-back::after,.lg-foot-in a::after{
      content:"";position:absolute;inset:-12px -6px}
    .bom-del{min-width:36px;min-height:36px;font-size:15px!important}
    .app .ws-seg button{padding-top:10px!important;padding-bottom:10px!important}
    .pv-seg button{min-height:36px}
    .lead-chan select{padding-top:5px;padding-bottom:5px}
  }
`;

export default async function RootLayout({ children }) {
  // Every page renders per request. The Content-Security-Policy (lib/csp.js,
  // sent by proxy.js) carries a fresh nonce each time, and Next can put that
  // nonce on its own scripts only while rendering for that request: a page
  // built ahead of time would carry none, and the policy would block it.
  await connection();
  return (
    // suppressHydrationWarning: NO_FLASH stamps data-theme on <html> before
    // React hydrates, by design, so the attribute never matches the server's.
    // It applies to this element's own attributes only, not to the tree below.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#FFFFFF" />
        <style dangerouslySetInnerHTML={{ __html: THEME_VARS }} />
        {/* VoltMira's two faces, Inter Tight for headings and Inter for text, served by this site (the same files as the
            consumer pages): no page asks another host for a font, so no visitor's address reaches a font provider. */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link rel="stylesheet" href="/app/fonts.css?v=1" />
      </head>
      {/* Vercel Analytics only in production: in development it loads a debug
          script from another host, which the CSP rightly blocks on every page */}
      <body style={{ margin: 0 }}>
        {/* the theme before paint, written into the server's HTML only (components/ThemeScript.jsx); allowed by its
            hash (lib/inlineScripts.js, lib/csp.js) */}
        <ThemeScript />
        {/* the installed app's opening screen, on a full load only */}
        <BootSplash />
        {/* back, forward, reload and the PDF viewer: only in the installed (home-screen) app */}
        <AppNavBar />
        {children}{process.env.NODE_ENV === "production" && <Analytics />}
      </body>
    </html>
  );
}
