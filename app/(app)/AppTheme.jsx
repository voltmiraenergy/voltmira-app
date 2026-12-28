// app/(app)/AppTheme.jsx — the authenticated app's design system.
//
// This is the SAME visual language as the public live demo
// (app/_landing/demo.html): identical tokens, sidebar, buttons, chips, cards,
// tables, KPI strip, activity feed, and entrance animations. Ported verbatim so
// the signed-in app is a 1-of-1 match to what clients see in the demo.
//
// It is rendered once by app/(app)/layout.jsx, so it only loads on authed
// routes — the generic class names (.card/.btn/.field/.band) can never collide
// with the login page's own scoped <style> (different layout, never co-mounted).
// Fonts (Space Grotesk / Inter) and the no-flash theme script live in the root
// layout and are shared across the whole site.

const CSS = `
  /* corners (2026-12-26): what you press or type into has the button corner, var(--btn-r,6px); a box around a row of tabs is 2px more;
     a switch and a slider's track are round. What only holds something (cards, windows, tables, photos, tags) stays square: it reads
     var(--screen-radius, its old value), and --screen-radius is 0 on a screen only, so the invoice and report PDFs printed from these
     pages keep their own corners. To change every button at once, set --btn-r on :root.
     Leaflet's own stylesheet rounds the map controls; .app outranks it whatever order the two load in. */
  @media screen{:root{--screen-radius:0}
    .app .leaflet-bar a,.app .leaflet-bar a:first-child,.app .leaflet-bar a:last-child,
    .app .leaflet-touch .leaflet-bar a:first-child,.app .leaflet-touch .leaflet-bar a:last-child,
    .app .leaflet-control-layers,.app .leaflet-popup-content-wrapper,.app .leaflet-tooltip{border-radius:0}
    .app .leaflet-bar{border-radius:var(--btn-r,6px);overflow:hidden}}
  :root{
    /* the VoltMira brand (public/landing/v14/brand.css): white ground, forest ink, sun-yellow key action, sand for quiet fills */
    --ground:#FFFFFF;
    --paper:#F5F3ED; --paper-2:#FFFFFF;
    --ink:#10281D; --ink-2:#0B1F16; --ink-soft:#34473C;
    --green:#1E6B4E; --green-soft:#2A8563; --green-tint:#E4EEE6;
    --amber:#E89B2D; --amber-soft:#F0A945; --amber-tint:#FBF0DD;
    --muted:#5A675F; --line:#E4E0D4; --hair:#CBC7B6;
    --red:#A8432E; --red-tint:#F7E6E1;
    --amber-ink:#8F5609; --on-green:#fff; --on-amber:#1B1305;
    --blue:#3D6B8E; --blue-tint:#E4EDF4;
    --white-dim:rgba(255,255,255,.66); --white-faint:rgba(255,255,255,.62); --white-line:rgba(255,255,255,.12);
    --shadow:none;
    --shadow-lg:0 18px 44px -22px rgba(16,40,29,.42);
    --radius:8px; --trans:.25s ease;
    --font-d:'Inter Tight','Inter',system-ui,sans-serif;
    --font-b:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;
    --font-m:'Inter',system-ui,sans-serif;
  }
  html[data-theme="dark"]{
    /* the same brand at night: forest ground, warm ink, the sun yellow kept for the key action */
    --ground:#0B1510;
    --paper:#14211B; --paper-2:#101C16; --ink:#EDF2EC; --ink-2:#F3F5EF; --ink-soft:#C2CDC4;
    --green:#4FB584; --green-soft:#3FAE6A; --green-tint:rgba(79,181,132,.16);
    --amber:#EBA542; --amber-soft:#F6B93B; --amber-tint:rgba(235,165,66,.15);
    --muted:#93A399; --line:#22332A; --hair:#39443B;
    --red:#E0725A; --red-tint:rgba(196,84,59,.2);
    --blue:#6FA0C4; --blue-tint:rgba(61,107,142,.22);
    --amber-ink:#F2B85F; --on-green:#07130D;
    --shadow:none;
    --shadow-lg:0 18px 44px -18px rgba(0,0,0,.65);
  }
  /* these use var(--ink) as a background — keep them dark when the theme flips */
  html[data-theme="dark"] .sidebar,
  html[data-theme="dark"] .more-sheet,
  html[data-theme="dark"] .toast,
  html[data-theme="dark"] .embed-code{ background:#080B09; }
  html[data-theme="dark"] .fchip.on{ background:#080B09; border-color:#080B09; color:#fff; }

  .app *{margin:0;padding:0;box-sizing:border-box}
  .app{font-family:var(--font-b);font-size:14.5px;color:var(--ink);accent-color:var(--green);
    display:grid;grid-template-columns:236px 1fr;min-height:100vh;
    opacity:0;animation:fadeIn .5s ease .03s forwards}
  @keyframes fadeIn{to{opacity:1}}
  .app h1,.app h2,.app h3,.app h4,.app .font-d{font-family:var(--font-d)}
  .app button{font-family:inherit;cursor:pointer}
  /* a plain button is only a starting point: written with no weight, so a button's own one-class border, ground and colour win */
  :where(.app) button{border:none;background:none;color:inherit}
  .app input,.app select,.app textarea{font-family:inherit;font-size:inherit;color:inherit}
  .app input:placeholder-shown,.app select{text-overflow:ellipsis}
  .app :focus-visible{outline:2px solid var(--amber);outline-offset:2px}
  .app ::selection{background:var(--amber-tint)}
  .app a{color:inherit}
  @media (prefers-reduced-motion:reduce){
    .app,.view{opacity:1!important;animation:none!important}
    .app *,.app *::before,.app *::after{animation-duration:.01ms!important;transition-duration:.01ms!important}
  }

  /* ============ Shell ============ */
  .sidebar{
    background:var(--ink);color:#fff;
    display:flex;flex-direction:column;padding:0 14px 16px;
    position:sticky;top:0;height:100vh;z-index:40;
    /* sized to fit (below); a very short window can still scroll, without a visible bar */
    overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none;
  }
  .sidebar::-webkit-scrollbar{display:none}
  /* Desktop and laptop: the whole app a step smaller, so a normal screen shows
     more of each page and the sidebar down to its sign-out. vh is zoomed too,
     so the sidebar asks for 100vh / zoom to stay the screen's full height. */
  @media (min-width: 1024px){
    .app{--app-zoom:.9;zoom:var(--app-zoom);min-height:calc(100vh / var(--app-zoom))}
    .sidebar{height:calc(100vh / var(--app-zoom))}
  }
  /* a shorter screen: the sidebar's spacing tightens step by step, so every tab and the sign-out fit */
  @media (min-width: 1024px) and (max-height: 980px){
    .logo{height:58px;margin-bottom:10px}
    .app .sidebar .side-search-desk{margin:0 0 8px;padding-top:8px;padding-bottom:8px}
    .nav{--nav-gap:1px;--nav-h-top:9px}
    .nav a{padding-top:6.5px;padding-bottom:6.5px}
    .sidebar .side-acts{margin-top:8px}
  }
  @media (min-width: 1024px) and (max-height: 860px){
    .sidebar{padding-bottom:10px}
    .logo{height:52px;margin-bottom:8px}
    .sidebar .side-card .profile,.sidebar .side-credits,.sidebar .side-plan{padding-top:6px;padding-bottom:6px}
    .sidebar .side-acts .side-theme{padding-top:7px;padding-bottom:7px}
    .nav{--nav-h-top:6px}
    .app .nav-h{padding-bottom:1px;font-size:11.5px}
    .nav a{padding-top:4.5px;padding-bottom:4.5px;font-size:13.5px}
    .nav a svg{width:17px;height:17px}
  }
  @media (min-width: 1024px) and (max-height: 740px){
    .app .sidebar .side-search-desk{padding-top:6px;padding-bottom:6px}
    .nav{--nav-gap:0px;--nav-h-top:4px}
    .nav a{padding-top:3px;padding-bottom:3px}
  }
  @media (min-width: 1024px) and (max-height: 680px){
    .logo{height:44px;margin-bottom:6px}
    .app .sidebar .side-search-desk{margin-bottom:4px}
    .nav{--nav-h-top:2px}
    .nav a{padding-top:1.5px;padding-bottom:1.5px;font-size:13px}
    .sidebar .side-plan small{display:none}
  }
  /* the logo exactly as on the homepage, on a light green band across the top
     of the sidebar: the app's own green tint (selected tabs, icon tiles), so it
     belongs to the green sidebar while the logo keeps its real colours */
  .logo{display:flex;align-items:center;flex:none;height:72px;margin:0 -14px 18px;padding:0 24px;
    background:#E4EFE9;border-bottom:1px solid rgba(20,42,33,.12);text-decoration:none}
  .logo:focus-visible{outline-offset:-4px}
  /* "Studio" beside the logo (lib/brand.js): the wordmark's own face, size, weight and height (2026-12-08), in its ink, one word space
     apart; "VoltMira Studio" is 184 px, inside the sidebar's 188 */
  .logo-sub{margin-left:6px;font-family:'Inter Tight',Inter,system-ui,sans-serif;font-weight:800;font-size:20px;letter-spacing:-.02em;line-height:1;color:var(--logo-volt,#142A21);white-space:nowrap}
  .nav{display:flex;flex-direction:column;gap:var(--nav-gap,3px)}
  /* the menu's headings: a quiet word over each part of the work (SideNav.jsx) */
  .nav-g{display:flex;flex-direction:column;gap:var(--nav-gap,3px)}
  .app .nav-h{padding:var(--nav-h-top,13px) 12px 3px;font-size:12px;font-weight:600;line-height:1.3;color:var(--muted)}
  .nav a{
    display:flex;align-items:center;gap:11px;text-decoration:none;
    color:var(--white-dim);padding:9px 12px;border-radius:var(--btn-r,6px);
    font-size:14px;font-weight:500;transition:background .18s,color .18s;
  }
  .nav a svg{flex:none;opacity:.85}
  .nav a:hover{background:var(--white-line);color:#fff}
  .nav a.active{background:var(--amber);color:var(--on-amber);font-weight:600}
  .nav a.active svg{opacity:1}
  /* the mobile "More" bottom sheet + its trigger are hidden on desktop, where
     the full vertical nav already shows every tab */
  .nav-more{display:none}
  .more-sheet,.more-backdrop{display:none}
  .side-foot{margin-top:auto}
  .profile{display:flex;align-items:center;gap:11px;padding:12px;border-radius:var(--btn-r,6px);background:var(--white-line)}
  /* the profile and the plan as one surface: the person on top, their plan under a hairline */
  .side-card{border-radius:var(--btn-r,6px);background:var(--white-line);overflow:hidden}
  .side-card .profile{border-radius:0;background:none}
  .avatar{
    width:36px;height:36px;border-radius:50%;flex:none;
    background:var(--amber);color:var(--on-amber);
    display:grid;place-items:center;font-family:var(--font-d);font-weight:700;font-size:13.5px;
  }
  .avatar.sm{width:30px;height:30px;font-size:12px}
  .avatar.green{background:var(--green-tint);color:var(--green)}

  /* Initials tile for projects and clients (lib/Avatar.jsx). Square-ish, to
     stay visually distinct from the round .avatar that means "a person".
     Eight tones, picked from the name so a list reads as distinct rows. */
  .av-sq{
    flex:none;display:grid;place-items:center;
    font-family:var(--font-d);font-weight:700;letter-spacing:.01em;
    color:#fff;line-height:1;user-select:none;
  }
  .av-c0{background:#2F6FB3}
  .av-c1{background:#A96519}
  .av-c2{background:#6B54C6}
  .av-c3{background:#C0523A}
  .av-c4{background:#2B8464}
  .av-c5{background:#B0417E}
  .av-c6{background:#3E7D8C}
  .av-c7{background:#8A6D2F}
  .av-c8{background:#4E6BA8}
  .av-c9{background:#A0552B}

  /* project/client row: tile + the existing title/sub stack */
  .row-id{display:flex;align-items:center;gap:11px;min-width:0}
  .row-id .row-id-tx{min-width:0}
  .profile .who{line-height:1.3;min-width:0}
  .profile .who b{display:block;font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .profile .who span{font-size:11.5px;color:var(--white-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
  .side-theme{
    display:flex;align-items:center;gap:10px;width:100%;text-align:left;margin-top:10px;
    padding:10px 12px;border-radius:var(--btn-r,6px);cursor:pointer;font-size:14px;font-weight:500;
    color:var(--white-dim);background:var(--white-line);transition:color .15s,background .15s;
  }
  .side-theme:hover{color:#fff;background:rgba(255,255,255,.18)}
  /* the sidebar's last line: the theme as an icon (sun or moon), then the sign-out */
  /* the dashboard's loan applications (dashboard/LoanApps.jsx) */
  .dx-loan-list{list-style:none;margin:0;padding:0;display:grid}
  .dx-loan{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 2px;border-top:1px solid var(--line);text-decoration:none;color:inherit}
  .dx-loan-list li:first-child .dx-loan{border-top:0}
  .dx-loan-who{display:grid;gap:2px;min-width:0}
  .dx-loan-who b{font-size:14px;color:var(--ink)}
  .dx-loan-who small{font-size:12.5px;color:var(--muted)}
  .dx-loan-st{flex:none;font-size:12px;font-weight:700;padding:3px 9px;border-radius:var(--screen-radius,4px);background:var(--paper);color:var(--ink-2)}
  .dx-loan-st.s-approved,.dx-loan-st.s-funded{background:var(--green-tint);color:var(--green)}
  .dx-loan-st.s-rejected,.dx-loan-st.s-failed{background:var(--red-tint,#F7E6E1);color:var(--red,#C4543B)}
  .side-acts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px;margin-top:10px;align-items:stretch}
  .side-acts .side-theme{margin-top:0;width:auto;padding:10px 12px;justify-content:center}
  .side-acts .side-theme-tx{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
  .side-acts .reset-link{margin-top:0;width:auto;display:flex;align-items:center;justify-content:center;padding:0 12px;border-radius:var(--btn-r,6px);
    border:1px solid var(--white-line);font-size:13.5px;color:var(--white-dim);white-space:nowrap}
  .reset-link{
    display:block;width:100%;text-align:center;margin-top:10px;
    background:transparent;color:var(--white-faint);font-size:12px;font-weight:500;
    padding:6px;border-radius:var(--btn-r,6px);transition:color .15s,background .15s;
  }
  .reset-link:hover{color:#fff;background:var(--white-line)}
  .side-credits{display:flex;align-items:center;gap:10px;padding:10px 12px;border-top:1px solid var(--white-line);
    text-decoration:none;color:inherit;transition:background .15s}
  .side-credits:hover{background:rgba(255,255,255,.07)}
  .side-credits:focus-visible{outline-offset:-2px}
  .side-credits .sp-ico{background:rgba(235,165,66,.18);color:var(--amber-soft)}
  .side-credits:hover .sp-go{color:#fff;transform:translateX(2px)}
  .sc-bar{display:block;height:5px;border-radius:var(--screen-radius,3px);background:var(--white-line);margin:5px 0 4px;overflow:hidden}
  .sc-bar i{display:block;height:100%;border-radius:var(--screen-radius,3px);background:var(--amber-soft)}
  .sc-bar.is-full i{background:var(--red)}
  .side-plan{display:flex;align-items:center;gap:10px;padding:10px 12px;border-top:1px solid var(--white-line);
    text-decoration:none;color:inherit;transition:background .15s}
  .side-plan:hover{background:rgba(255,255,255,.07)}
  .side-plan:focus-visible{outline-offset:-2px}
  .sp-ico{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:var(--screen-radius,8px);font-style:normal;
    background:rgba(235,165,66,.18);color:var(--amber-soft)}
  .side-plan.is-free .sp-ico{background:var(--white-line);color:var(--white-dim)}
  .sp-tx{flex:1;min-width:0;line-height:1.25}
  .sp-tx b{display:block;font-size:13px;font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sp-tx small{display:block;font-size:11.5px;color:var(--white-faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sp-go{flex:none;color:var(--white-faint);transition:transform .15s,color .15s}
  .side-plan:hover .sp-go{color:#fff;transform:translateX(2px)}

  .main{min-width:0;display:flex;flex-direction:column;background:var(--paper)}
  .view{padding:26px 30px 48px;max-width:1180px;width:100%;margin:0 auto;animation:viewIn .3s ease}
  @keyframes viewIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}

  /* ============ Shared components ============ */
  .page-head{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:22px}
  .page-head h1{font-size:24px;font-weight:700;letter-spacing:-.02em}
  .page-head .sub{font-size:13.5px;color:var(--muted);width:100%;margin-top:-6px}
  .spacer{flex:1}

  .btn{
    display:inline-flex;align-items:center;justify-content:center;gap:8px;
    font-size:14px;font-weight:600;font-family:var(--font-b);
    padding:10.5px 17px;border-radius:var(--btn-r,6px);border:1px solid transparent;text-decoration:none;
    transition:transform .14s,box-shadow .18s,background .18s,border-color .18s,color .18s;
    white-space:nowrap;user-select:none;
  }
  .btn:active{transform:scale(.97)}
  /* flat, as the consumer site's buttons: the colour says which one matters, not a glow under it */
  .btn.primary{background:var(--green);color:var(--on-green);box-shadow:none}
  .btn.primary:hover{background:var(--green-soft)}
  .btn.amber{background:var(--amber);color:var(--on-amber);box-shadow:none}
  .btn.amber:hover{background:var(--amber-soft)}
  .btn.ghost{background:var(--paper-2);border-color:var(--line);color:var(--ink);border-style:solid;border-width:1px}
  .btn.ghost:hover{border-color:var(--green);color:var(--green)}
  .btn.danger{background:var(--paper-2);border-color:var(--line);color:var(--red)}
  .btn.danger:hover{border-color:var(--red);background:var(--red-tint)}
  .btn.sm{padding:7px 12px;font-size:13px;border-radius:var(--btn-r,6px)}
  .btn.icon{padding:8px;border-radius:var(--btn-r,6px)}
  .btn:disabled{opacity:.5;cursor:not-allowed;transform:none!important;box-shadow:none!important}
  /* the messengers keep their own colours (people know them by it), a shade deeper so the white name reads (4.5:1),
     drawn flat like every other button; the client's page uses the same three */
  .btn.wapp{background:#1D8449;color:#fff}
  .btn.wapp:hover{background:#1A7841}
  .btn.viber{background:#6F5CEF;color:#fff}
  .btn.viber:hover{background:#6352DE}
  .btn.tg{background:#1A7DAE;color:#fff}
  .btn.tg:hover{background:#176E99}
  .share-lbl{font-size:12px;font-weight:600;color:var(--muted);margin:2px 0 6px}
  .share-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px}
  .share-row .btn{justify-content:center;padding:11px 8px;min-height:44px}

  /* "You're looking at sample data" — amber, same family as the demo strip.
     Filtering sample rows out of the KPIs would break the demo button; naming
     them is what actually prevents the embarrassing version of this. */
  .sample-bar{display:flex;align-items:center;gap:11px;flex-wrap:wrap;margin-bottom:16px;
    padding:9px 13px;border-radius:var(--screen-radius,6px);background:var(--amber-tint);
    border:1px solid color-mix(in srgb,var(--amber) 40%,transparent)}
  .sample-badge{font-family:var(--font-d);font-size:12.5px;font-weight:700;letter-spacing:0;
    color:var(--on-amber);background:var(--amber);border-radius:var(--screen-radius,4px);padding:3px 9px;flex:none}
  .sample-note{font-size:13px;color:var(--ink);opacity:.85;flex:1;min-width:0;line-height:1.45}
  .sample-cta{flex:none;font-size:12.5px;font-weight:600;color:var(--ink);text-decoration:none;
    border-bottom:1.5px solid color-mix(in srgb,var(--ink) 40%,transparent);padding-bottom:1px}
  .sample-cta:hover{border-bottom-color:var(--ink)}
  /* Funnel € column */
  .pf-eur{flex:none;min-width:74px;text-align:right;font-size:12px;color:var(--muted);
    font-variant-numeric:tabular-nums}
  @media(max-width:560px){.pf-eur{display:none}}

  /* Demo workspace strip. Amber (the attention token) rather than a loud red:
     it should read as context, not as an error, while presenting to a client. */
  /* Deposit chooser in the proforma modal */
  .dep-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px}
  .dep-opt{display:flex;align-items:center;justify-content:center;padding:11px 8px;border-radius:var(--btn-r,6px);
    border:1.5px solid var(--line);background:var(--paper-2);color:var(--muted);
    font-size:13.5px;font-weight:600;cursor:pointer;transition:border-color .15s,color .15s,background .15s}
  .dep-opt:hover{border-color:var(--green);color:var(--ink)}
  .dep-opt.on{border-color:var(--green);color:var(--green);background:var(--green-tint)}
  .dep-amount{font-family:var(--font-d);font-size:24px;font-weight:700;letter-spacing:-.02em;
    color:var(--ink);margin-bottom:16px}
  .dep-amount span{font-size:14px;font-weight:500;color:var(--muted)}
  @media (pointer:coarse){ .app .dep-opt{min-height:44px} }

  /* Email-the-PDF row in the share modal */
  .email-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
  .email-row input{flex:999 1 200px;min-width:0;border:1px solid var(--line);background:var(--paper-2);
    border-radius:var(--btn-r,6px);padding:10px 12px;font-size:14px}
  .email-row input:focus{outline:2px solid var(--amber);outline-offset:1px}
  .email-row .btn{flex:1 0 auto}
  .email-row .btn:disabled{opacity:.5;cursor:not-allowed}
  .email-msg{font-size:12.5px;line-height:1.45;margin:-4px 0 10px}
  .email-msg.ok{color:var(--green)}
  .email-msg.bad{color:var(--red)}

  /* no signal (OfflineReady.jsx): a plain strip, no dot, no motion */
  .offline-bar .offline-waiting{display:block;margin-top:2px}
  .offline-bar{margin-bottom:14px;padding:10px 14px;border-radius:var(--screen-radius,6px);font-size:13px;line-height:1.45;color:var(--ink);
    background:var(--paper-2);border:1px solid var(--line)}
  /* a quote drafted with no signal (app/(app)/projects/draft) */
  .dr-form{display:grid;gap:12px}
  .dr-form .field{display:grid;gap:5px}
  .dr-form .field span{font-size:13px;font-weight:600;color:var(--muted)}
  .dr-saved{margin:0;font-size:12.5px;color:var(--muted)}
  .dr-msg{margin:0;font-size:13px;color:var(--amber)}
  /* a long page folded on a phone (components/FoldColumn.jsx) */
  .fold-wrap{display:grid;gap:6px}
  .fold-wrap:has(> .fold-body:empty){display:none}
  .fold-body.closed{overflow:hidden;position:relative;border-radius:var(--screen-radius,8px)}
  .fold-body.closed::after{content:"";position:absolute;inset:auto 0 0 0;height:64px;pointer-events:none;
    background:linear-gradient(to bottom,transparent,var(--paper))}
  .fold-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:6px 14px;
    border:1px solid var(--line);border-radius:var(--btn-r,6px);background:var(--paper-2);color:var(--ink);font:600 13.5px/1 inherit;cursor:pointer}
  .fold-btn:hover,.fold-btn:focus-visible{border-color:var(--ink)}
  /* the back bar on inner pages (components/MobileBack.jsx): phones and the installed app only */
  .m-back{display:none}
  @media (max-width: 900px){.m-back{display:flex}}
  .m-back.is-app{display:flex}
  .main:has(.back-link) .m-back{display:none}
  /* documents with their own close button (the bankability report), and never on paper */
  .main:has(.rp-close) .m-back{display:none}
  @media print{.m-back{display:none!important}}
  .m-back{position:sticky;top:env(safe-area-inset-top,0px);z-index:30;margin:-6px 0 10px;padding:4px 0;
    background:color-mix(in srgb,var(--paper) 92%,transparent);backdrop-filter:blur(6px)}
  .m-back-btn{display:inline-flex;align-items:center;gap:4px;min-height:40px;padding:6px 12px 6px 6px;border:0;border-radius:var(--btn-r,6px);
    background:transparent;color:var(--ink);font:600 15px/1 inherit;cursor:pointer}
  .m-back-btn:hover,.m-back-btn:focus-visible{background:var(--paper-2)}
  .side-admin{display:block;margin-top:8px;padding:7px 10px;border-radius:var(--btn-r,6px);font-size:12.5px;font-weight:600;color:var(--amber);text-decoration:none;border:1px dashed color-mix(in srgb,var(--amber) 45%,transparent)}
  .side-admin:hover{background:color-mix(in srgb,var(--amber) 12%,transparent)}
  /* the demo notice (components/DemoChip.jsx): one slim line at the top of the page at every width, so it never stands over anything */
  .demo-chip{display:flex;align-items:center;gap:6px 14px;width:calc(100% - 60px);max-width:1120px;margin:20px auto -4px;padding:5px 14px 5px 5px;border-radius:0;
    background:var(--paper-2);border:1px solid color-mix(in srgb,var(--amber) 45%,transparent)}
  .demo-chip .demo-badge{font-family:var(--font-d);font-size:12.5px;font-weight:700;letter-spacing:0;border:0;cursor:pointer;
    color:var(--on-amber);background:var(--amber);border-radius:var(--btn-r,6px);padding:4px 10px;flex:none}
  .demo-chip span.demo-badge{cursor:default;border-radius:0}
  .demo-chip button.demo-badge{display:none}
  .demo-note{flex:1;min-width:0;font-size:13px;line-height:1.45;color:var(--ink)}
  .demo-cta{flex:none;font-size:12.5px;font-weight:600;color:var(--ink);text-decoration:none;
    border-bottom:1.5px solid color-mix(in srgb,var(--ink) 40%,transparent);padding-bottom:1px}
  .demo-cta:hover{border-bottom-color:var(--ink)}
  /* a phone has room for the tag and the link; a tap on the tag opens the sentence under them */
  @media (max-width:768px){
    .demo-chip{flex-wrap:wrap;justify-content:space-between;width:auto;max-width:none;margin:0 0 10px;padding-right:10px}
    .demo-chip span.demo-badge{display:none}
    .demo-chip button.demo-badge{display:block}
    .demo-note{display:none;order:3;flex:1 1 100%;padding:2px 5px 4px}
    .demo-chip.is-open .demo-note{display:block}
  }
  @media print{.demo-chip{display:none!important}}
  /* a folded part (details): the words, then one chevron that turns when it opens, the same everywhere, never the browser's own black
     triangle. A card's title has it at its far right. Folds with their own icon (.st-fold, .sd-more, .sd-result-more, the guide) keep it. */
  .app :is(.cs-how,.sv-portals,.sv-hist,.bl-hist,.gs-hist,.gs-ov,.gs-sms,.pf-table,.pf-rule-d,.pf-more,.pl-p90,.tr-waive) > summary{display:flex;align-items:center;gap:9px;width:fit-content;max-width:100%;list-style:none}
  .app :is(.cs-how,.sv-portals) > summary{width:auto;justify-content:space-between}
  .app :is(.cs-how,.sv-portals,.sv-hist,.bl-hist,.gs-hist,.gs-ov,.gs-sms,.pf-table,.pf-rule-d,.pf-more,.pl-p90,.tr-waive) > summary::-webkit-details-marker{display:none}
  .app :is(.cs-how,.sv-portals,.sv-hist,.bl-hist,.gs-hist,.gs-ov,.gs-sms,.pf-table,.pf-rule-d,.pf-more,.pl-p90,.tr-waive) > summary::after{content:"";flex:none;width:7px;height:7px;margin:-4px 3px 0 0;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg);transition:transform .16s}
  .app :is(.cs-how,.sv-portals,.sv-hist,.bl-hist,.gs-hist,.gs-ov,.gs-sms,.pf-table,.pf-rule-d,.pf-more,.pl-p90,.tr-waive)[open] > summary::after{transform:rotate(-135deg);margin-top:4px}

  .card{background:var(--paper-2);border:1px solid var(--line);border-radius:var(--screen-radius,var(--radius));padding:20px;box-shadow:var(--shadow)}
  .card h3{font-size:12px;font-weight:600;letter-spacing:0;color:var(--muted);margin-bottom:15px}

  .chip{
    display:inline-flex;align-items:center;gap:6px;
    font-size:12px;font-weight:600;padding:5px 11px;border-radius:var(--screen-radius,4px);
    border:1px solid transparent;cursor:pointer;transition:filter .15s;user-select:none;
  }
  .chip:hover{filter:brightness(.94)}
  .chip.draft{background:var(--paper);border-color:var(--line);color:var(--muted)}
  .chip.st-pick{appearance:none;-webkit-appearance:none;cursor:pointer;border:0;font-family:inherit;text-align:center;text-align-last:center}
  .chip.st-pick:focus-visible{outline:2px solid var(--green);outline-offset:2px}
  .chip.st-pick option{background:var(--paper-2);color:var(--ink)}
  .act-err{display:block;margin-top:4px;max-width:240px;font-size:12px;line-height:1.4;color:var(--red);white-space:normal}
  .chip.sent{background:var(--blue-tint);color:var(--blue)}
  .chip.won{background:var(--green-tint);color:var(--green)}
  .chip.lost{background:var(--red-tint);color:var(--red)}
  .chip.static{cursor:default}
  .chip.hot{background:var(--amber-tint);color:var(--amber-ink)}

  .field{margin-bottom:15px}
  .field:last-child{margin-bottom:0}
  .field label{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;font-weight:500;color:var(--muted);margin-bottom:7px}
  .field label output{color:var(--green);font-family:var(--font-d);font-weight:700;font-size:15px}
  .input{
    width:100%;background:var(--paper-2);border:1px solid var(--line);
    font-size:14.5px;padding:10px 12px;border-radius:var(--btn-r,6px);transition:border-color .18s,box-shadow .18s;
  }
  /* a text field, a list and a date: one height at every size, so the fields of a row are level */
  .input:where(:not(textarea)){line-height:1.3}
  .input:where([type=date],[type=month],[type=time],[type=datetime-local]){padding-top:9px;padding-bottom:9px}
  .input:hover{border-color:#CFCCBD}
  .input:focus{border-color:var(--green);outline:none;box-shadow:0 0 0 3px rgba(30,107,78,.12)}
  select.input{cursor:pointer;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2366756C' stroke-width='2' fill='none' stroke-linecap='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center;padding-right:34px}
  /* every other drop-down list has the same arrow as a field's, never the browser's own */
  html .app :is(.jb-move select,select.cl-preset,select.pv-input,.ld-dlg-grid select){appearance:none;-webkit-appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2366756C' stroke-width='2' fill='none' stroke-linecap='round'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center;padding-right:32px}
  textarea.input{resize:vertical;min-height:52px}

  .app input[type=range]{
    -webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:999px;
    background:linear-gradient(90deg,var(--amber) var(--fill,30%),var(--line) var(--fill,30%));
  }
  .app input[type=range]::-webkit-slider-thumb{
    -webkit-appearance:none;appearance:none;width:22px;height:22px;border-radius:50%;
    background:var(--amber);border:3px solid var(--paper-2);
    box-shadow:0 0 0 1px var(--amber),0 2px 8px rgba(20,42,33,.25);cursor:grab;transition:transform .14s;
  }
  .app input[type=range]::-webkit-slider-thumb:hover{transform:scale(1.12)}
  .app input[type=range]:active::-webkit-slider-thumb{cursor:grabbing;transform:scale(1.16)}
  .app input[type=range]::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:var(--amber);border:3px solid var(--paper-2);box-shadow:0 0 0 1px var(--amber),0 2px 8px rgba(20,42,33,.25);cursor:grab}
  .app input[type=range]::-moz-range-progress{height:6px;border-radius:999px;background:var(--amber)}

  /* A slider alone can't hit an exact value once its range is wide — pair it
     with a plain number box wherever precision matters. */
  .slider-row{display:flex;align-items:center;gap:10px}
  .slider-row input[type=range]{flex:1;min-width:0}
  .slider-num{width:78px;flex:none;text-align:right;font-variant-numeric:tabular-nums;
    padding:7px 9px;border-radius:var(--btn-r,6px);border:1px solid var(--line);background:var(--paper-2);
    color:var(--ink);font-size:13px}
  .slider-num:focus{outline:2px solid var(--amber);outline-offset:1px}

  .check{
    display:flex;align-items:center;gap:12px;cursor:pointer;
    background:var(--paper-2);border:1px solid var(--line);
    padding:12px;border-radius:var(--btn-r,6px);transition:border-color .18s;user-select:none;
  }
  .check:hover{border-color:var(--amber)}
  .check input{position:absolute;opacity:0;pointer-events:none}
  .toggle-pill{width:42px;height:24px;border-radius:999px;background:var(--line);position:relative;flex:none;transition:background var(--trans)}
  .toggle-pill::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--paper-2);box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform var(--trans)}
  .check input:checked + .toggle-pill{background:var(--green)}
  .check input:checked + .toggle-pill::after{transform:translateX(18px)}
  .check input:focus-visible + .toggle-pill{outline:2px solid var(--amber);outline-offset:2px}
  .check .txt{font-size:13.5px;font-weight:500;line-height:1.35}
  .check .txt small{display:block;color:var(--muted);font-size:12px;font-weight:400}

  /* A 2-way segmented choice — e.g. grid-tied vs hybrid system type — where a
     toggle switch undersells the fact that these are two distinct options,
     not an on/off modifier. */
  .seg2{display:flex;border:1px solid var(--line);border-radius:calc(var(--btn-r,6px) + 2px);padding:3px;gap:3px;margin-top:10px;background:var(--paper)}
  .seg2 button{flex:1;padding:9px 10px;border:none;border-radius:var(--btn-r,6px);background:none;color:var(--muted);
    font-family:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:background .15s,color .15s}
  .seg2 button:hover{color:var(--ink)}
  .seg2 button.on{background:var(--green);color:var(--on-green)}

  /* Tables */
  .tbl-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
  .tbl{width:100%;border-collapse:collapse}
  .tbl th{font-size:12.5px;font-weight:600;letter-spacing:0;color:var(--muted);text-align:left;padding:9px 12px;border-bottom:1px solid var(--line)}
  .tbl td{padding:12px;border-bottom:1px solid var(--line);font-size:13.5px;vertical-align:middle}
  .tbl tr:last-child td{border-bottom:none}
  .tbl tbody tr{transition:background .15s}
  .tbl tbody tr:hover{background:var(--paper)}
  .tbl .t-title{font-weight:600;font-family:var(--font-d);font-size:14px;cursor:pointer;color:var(--ink);text-decoration:none}
  .tbl .t-title:hover{color:var(--green);text-decoration:underline;text-underline-offset:3px}
  .tbl .t-sub{color:var(--muted);font-size:12px;margin-top:2px}
  .tbl th.th-sort a{cursor:pointer;user-select:none;white-space:nowrap}
  .tbl th.th-sort:hover{color:var(--ink)}
  .tbl .sort-arr{font-size:9px;opacity:.8}
  .avatar.sm.green{font-size:12px}
  .row-acts{display:flex;gap:5px;justify-content:flex-end}
  .row-acts .btn.icon{color:var(--muted);border-color:transparent}
  .row-acts .btn.icon:hover{color:var(--green);background:var(--green-tint)}
  .row-acts .btn.icon.del:hover{color:var(--red);background:var(--red-tint)}
  .row-acts .btn.icon.win:hover{color:var(--green);background:var(--green-tint)}
  .row-acts .btn.icon.ok{color:var(--green)}

  /* Quote aging + engagement (pipeline intelligence) */
  .age{display:inline-block;margin-top:5px;font-size:11px;font-weight:600;color:var(--muted);white-space:nowrap}
  .age.warn{color:var(--amber-ink)}
  .age.bad{color:var(--red)}
  .opens{font-family:var(--font-d);font-weight:700;font-size:14px}
  .opens.hot{color:var(--amber-ink)}
  .note-dot{margin-left:6px;font-size:12px;cursor:help;vertical-align:middle}
  .tpl-item:hover{background:var(--paper)}

  /* Bulk action bar (projects) */
  .bulkbar{display:none;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;padding:10px 14px;background:var(--paper-2);border:1px solid var(--line);border-radius:var(--screen-radius,var(--radius));box-shadow:var(--shadow)}
  /* The bulk editor only appears once at least one quote is ticked, so it reads as
     "act on selected", never as a filter that does nothing. */
  .bulk-form:has(input.bulk-id:checked) .bulkbar{display:flex;animation:viewIn .2s ease}
  .bulkbar .bb-lbl{font-size:12.5px;color:var(--ink);font-weight:600}
  .bulkbar .bb-clear{font-size:12.5px;color:var(--muted);background:none;border:none;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
  .bulkbar .bb-clear:hover{color:var(--ink)}
  .bulkbar .chip{cursor:pointer}
  .tbl .col-sel{width:34px;padding-right:2px}
  .tbl .col-sel input{width:15px;height:15px;accent-color:var(--green);cursor:pointer;vertical-align:middle}

  /* Dashboard "Needs follow-up" strip */

  /* KPI strip */
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px;margin-bottom:22px}
  .kpi{background:var(--paper-2);border:1px solid var(--line);border-radius:var(--screen-radius,var(--radius));padding:16px 18px;box-shadow:var(--shadow)}
  .kpi b{display:block;font-family:var(--font-d);font-size:25px;font-weight:700;letter-spacing:-.02em;line-height:1.1}
  .kpi span{font-size:12px;color:var(--muted)}
  .kpi .up{color:var(--green)}

  /* Sales pipeline funnel (dashboard) */
  .pipe-funnel{display:flex;flex-direction:column;gap:12px}
  .pf-row{display:flex;align-items:center;gap:12px}
  .pf-lbl{width:74px;flex:none;font-size:12.5px;color:var(--muted)}
  .pf-track{flex:1;height:30px;background:var(--paper);border-radius:var(--screen-radius,8px);overflow:hidden;min-width:40px}
  .pf-track i{display:block;height:100%;border-radius:var(--screen-radius,8px);min-width:3px;transform-origin:left;animation:pf-grow .6s cubic-bezier(.22,.9,.28,1) both}
  @keyframes pf-grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
  .pf-val{flex:none;min-width:30px;text-align:right;font-family:var(--font-d);font-weight:700;font-size:16px;line-height:1}

  /* Bands (editor scenarios) */
  .bands{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .band{border-radius:var(--screen-radius,6px);padding:15px 15px 14px;border:1px solid var(--line);background:var(--paper-2);position:relative;overflow:hidden}
  .band::before{content:"";position:absolute;inset:0 auto 0 0;width:4px;background:var(--band-c)}
  .band.pess{--band-c:var(--red)} .band.expc{--band-c:var(--amber)} .band.opti{--band-c:var(--green)}
  .band .tag{font-size:12.5px;font-weight:600;letter-spacing:0;color:var(--band-c);margin-bottom:8px}
  .band .yrs{font-family:var(--font-d);font-size:26px;font-weight:700;letter-spacing:-.02em;line-height:1}
  .band .yrs small{font-size:12.5px;font-weight:500;color:var(--muted)}
  .band .roi{font-size:12px;color:var(--muted);margin-top:6px}
  .band .roi b{color:var(--ink)}

  /* yield calibration measured from the installed base */
  .cal-note{margin-top:10px;padding:11px 13px;background:var(--green-tint);border-radius:var(--screen-radius,6px)}
  .cal-note .cal-h{font-size:12.5px;font-weight:600;color:var(--green);line-height:1.45}
  .cal-note .cal-s{font-size:11px;color:var(--muted);margin-top:3px;line-height:1.45}

  /* NPV / IRR / LCOE, under the payback bands */
  .fin-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:16px}
  .fin-metrics .fm{background:var(--paper);border:1px solid var(--line);border-radius:var(--screen-radius,6px);padding:11px 13px}
  .fin-metrics .fm b{display:block;font-family:var(--font-d);font-size:18px;font-weight:700;letter-spacing:-.01em;
    font-variant-numeric:tabular-nums;color:var(--ink)}
  .fin-metrics .fm span{display:block;margin-top:2px;font-size:10.5px;color:var(--muted);line-height:1.35}
  .disc-row{display:block;margin-top:12px;font-size:12px;font-weight:600;color:var(--muted)}
  .disc-row output{color:var(--green);font-family:var(--font-d);font-weight:700;margin-left:6px}
  /* the knob is 22 px (28 on touch) on a 6 px track: it needs this much to clear its own label */
  .disc-row input[type=range]{display:block;margin:18px 0 10px}

  /* Chart legend */
  .legend{display:flex;flex-wrap:wrap;gap:14px;font-size:11.5px;color:var(--muted);margin-top:8px}

  /* Activity feed */
  .feed{list-style:none;display:flex;flex-direction:column}
  .feed li{display:flex;gap:12px;padding:11px 0;border-bottom:1px solid var(--line);font-size:13px;align-items:flex-start}
  .feed li:last-child{border-bottom:none}
  .feed .f-ic{width:30px;height:30px;border-radius:var(--screen-radius,6px);flex:none;display:grid;place-items:center;background:var(--green-tint);color:var(--green)}
  .feed .f-ic.amber{background:var(--amber-tint);color:var(--amber-ink)}
  .feed .f-ic.blue{background:var(--blue-tint);color:var(--blue)}
  .feed .f-tx{flex:1;line-height:1.45;color:var(--ink)}
  .feed .f-tx b{font-weight:600}
  .feed time{color:var(--muted);font-size:11.5px;white-space:nowrap;padding-top:2px}
  .feed-scroll{max-height:348px;overflow-y:auto;margin:0 -6px;padding:0 6px;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
  .feed .f-day{position:sticky;top:0;z-index:2;list-style:none;display:block;background:var(--paper-2);padding:5px 2px;margin:2px 0;font-size:12.5px;letter-spacing:0;color:var(--muted);border-bottom:1px solid var(--line)}
  /* a feed row that points at a quote/settings becomes a clickable link */
  .feed a.f-link{display:flex;gap:12px;align-items:flex-start;width:100%;text-decoration:none;color:inherit;margin:-11px 0;padding:11px 6px;border-radius:var(--btn-r,6px);transition:background .15s}
  .feed a.f-link:hover{background:rgba(20,42,33,.05)}
  html[data-theme="dark"] .feed a.f-link:hover{background:rgba(255,255,255,.05)}
  .empty{text-align:center;color:var(--muted);font-size:13.5px;padding:34px 16px;border:1.5px dashed var(--line);border-radius:var(--screen-radius,6px);line-height:1.6}
  .empty b{display:block;font-family:var(--font-d);font-size:15px;color:var(--ink);margin-bottom:3px}

  /* Project editor layout */
  .editor{display:grid;grid-template-columns:minmax(280px,370px) 1fr;gap:20px;align-items:start}
  .stack{display:flex;flex-direction:column;gap:18px;min-width:0}
  .ed-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:20px}
  .back-link{display:inline-flex;align-items:center;gap:7px;color:var(--muted);font-size:13.5px;font-weight:500;text-decoration:none;padding:7px 12px 7px 8px;border-radius:var(--btn-r,6px);transition:background .15s,color .15s}
  .back-link:hover{background:var(--paper-2);color:var(--ink)}
  .proj-title{background:transparent;border:1px solid transparent;color:var(--ink);font-family:var(--font-d);font-size:21px;font-weight:700;letter-spacing:-.01em;padding:6px 10px;border-radius:var(--btn-r,6px);min-width:0;width:250px;transition:border-color .18s,background .18s}
  .proj-title:hover{border-color:var(--line)}
  .proj-title:focus{border-color:var(--green);background:var(--paper-2);outline:none}
  .pvgis-data{margin-top:9px;padding:9px 12px;border:1px solid var(--green);background:var(--green-tint);border-radius:var(--screen-radius,6px);font-size:12.5px;color:var(--muted);text-align:center}
  .pvgis-src{margin-top:4px;font-size:10.5px;color:var(--muted)}
  .pvgis-data .pvg-k{font-family:var(--font-d);font-weight:700;color:var(--green);font-size:15px}
  /* Headline figures sit in one tight row. They used to be gap:24px with a
     flex spacer pushing the donut to the far edge, which opened a dead band
     across the middle of the card at every width above ~700px. */
  .cost-line{display:flex;flex-wrap:wrap;gap:14px 28px;align-items:flex-start}
  .cost-line .k b{display:block;font-family:var(--font-d);font-size:24px;font-weight:700;letter-spacing:-.02em;line-height:1.15}
  .cost-line .k span{font-size:12px;color:var(--muted)}
  .cost-spec{margin-top:10px;font-size:12.5px;color:var(--muted)}
  .cost-spec b{font-family:var(--font-d);font-weight:700;color:var(--ink)}

  /* Self-consumption ring + legend */
  .self-split{display:flex;align-items:center;gap:18px;margin-top:16px;flex-wrap:wrap}
  .self-split .ss-ring{flex:none}
  .ss-legend{display:flex;flex-direction:column;gap:7px;min-width:0;flex:1}
  .ss-item{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink)}
  .ss-item i{width:9px;height:9px;border-radius:var(--screen-radius,3px);flex:none}
  .ss-item b{font-family:var(--font-d);font-weight:700;margin-left:2px}
  .ss-cov{font-size:11.5px;line-height:1.45;color:var(--muted);margin-top:2px;max-width:34ch}

  /* Investment vs lifetime-return breakdown */
  .cost-break{margin-top:18px;padding-top:16px;border-top:1px solid var(--line)}
  .cost-break .cb-t{font-size:12.5px;font-weight:600;letter-spacing:0;color:var(--muted);margin-bottom:11px}
  .cb-row{display:flex;align-items:center;gap:10px;margin-bottom:9px}
  .cb-row .cb-lbl{flex:0 0 92px;font-size:12.5px;color:var(--ink)}
  /* --line, not --paper: in dark, --paper (#0F1310) sits 1.07 contrast against
     the card (--paper-2 #171B16), so the unfilled part of the bar vanished.
     --line is the divider token and reads in both themes. */
  .cb-row .cb-track{flex:1;height:14px;background:var(--line);border-radius:var(--screen-radius,99px);overflow:hidden;min-width:40px}
  .cb-row .cb-track i{display:block;height:100%;border-radius:var(--screen-radius,99px);transition:width .4s var(--ease,ease)}
  .cb-row .cb-track .cb-cost{background:var(--amber)}
  .cb-row .cb-track .cb-life{background:var(--green)}
  .cb-row .cb-val{flex:0 0 auto;font-family:var(--font-d);font-size:13.5px;font-weight:700;min-width:64px;text-align:right}
  .cb-grant{font-size:11.5px;color:var(--muted);margin:2px 0 8px 102px}
  .cb-net{display:flex;justify-content:space-between;align-items:baseline;margin-top:11px;padding-top:11px;border-top:1px dashed var(--line)}
  .cb-net span{font-size:12.5px;color:var(--muted)}
  .cb-net b{font-family:var(--font-d);font-size:18px;font-weight:700;color:var(--green)}
  .cb-net b.neg{color:var(--red)}
  @media(max-width:560px){
    .cb-row .cb-lbl{flex-basis:78px;font-size:12px}
    .cb-row .cb-val{min-width:56px}
    .cb-grant{margin-left:88px}
  }

  /* Financing */
  .fin-split{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
  .fin-box{background:var(--paper);border:1px solid var(--line);border-radius:var(--screen-radius,6px);padding:18px;text-align:center}
  .fin-box .lbl{font-size:12.5px;color:var(--muted);margin-bottom:8px}
  .fin-box .big{font-family:var(--font-d);font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.05}
  .fin-box .big small{font-size:14px;font-weight:500;color:var(--muted)}
  .fin-box input{width:120px;background:transparent;border:none;border-bottom:2px solid var(--amber);font-family:var(--font-d);font-size:30px;font-weight:700;text-align:center;padding:0 0 2px}
  .fin-box input:focus{outline:none;border-bottom-color:var(--green)}
  .verdict{text-align:center;font-family:var(--font-d);font-size:15px;font-weight:600;padding:12px 16px;border-radius:var(--screen-radius,6px);transition:background .3s,color .3s}
  .verdict.good{background:var(--green-tint);color:var(--green)}
  .verdict.bad{background:var(--red-tint);color:var(--red)}

  /* Modal */
  /* a map numbers its layers up to 1000: kept inside the map, or it would lie over the bars and the windows */
  .leaflet-container{isolation:isolate}
  .app-flash{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:120;margin:0;padding:11px 16px;border-radius:0;max-width:min(560px,calc(100vw - 32px));background:#142A21;color:#fff;font-size:13.5px;font-weight:650;box-shadow:0 14px 34px -14px rgba(13,31,24,.55)}
  .app-flash.bad{background:#A93A22}
  @media (max-width:860px){.app-flash{bottom:calc(84px + env(safe-area-inset-bottom))}}
  .overlay{position:fixed;inset:0;background:rgba(13,31,24,.5);backdrop-filter:blur(3px);display:grid;place-items:center;padding:20px;z-index:100}
  .modal{background:var(--paper-2);border-radius:var(--screen-radius,8px);box-shadow:var(--shadow-lg);width:min(500px,100%);padding:26px;max-height:88vh;overflow:auto}
  .modal h4{font-size:18px;font-weight:700;margin-bottom:5px}
  .modal p.sub{font-size:13px;color:var(--muted);margin-bottom:18px;line-height:1.5}
  .link-row{display:flex;gap:8px;background:var(--paper);border:1px solid var(--line);border-radius:calc(var(--btn-r,6px) + 2px);padding:5px 5px 5px 13px;align-items:center;margin-bottom:16px}
  .link-row code{font-family:var(--font-d);font-size:13px;color:var(--green);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .prop-refresh-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:-6px 0 16px}
  .modal-acts{display:flex;gap:9px;flex-wrap:wrap}
  .modal-acts .btn{flex:1}

  /* Tabs */
  .tabbar{display:flex;gap:6px;margin-bottom:20px;border-bottom:1px solid var(--line)}
  .tab{font-size:14px;font-weight:600;font-family:var(--font-d);color:var(--muted);padding:11px 16px;border-bottom:2px solid transparent;margin-bottom:-1px;transition:color .15s,border-color .15s;display:inline-flex;align-items:center;gap:8px}
  .tab:hover{color:var(--ink)}
  .tab.on{color:var(--green);border-bottom-color:var(--green)}

  /* Monthly grid */
  .mo-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  .mo-cell label{display:block;font-size:11px;color:var(--muted);margin-bottom:3px;font-weight:500}
  .mo-cell .mo-in{padding:7px 8px;font-size:13px;text-align:center}
  @media (max-width:520px){.mo-grid{grid-template-columns:repeat(3,1fr)}}

  /* Grids */
  .grid-2{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}
  .dash-grid{display:grid;grid-template-columns:1.55fr 1fr;gap:18px;align-items:start}
  .filters{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:16px}
  .filters .input{width:220px}

  /* ---------------- Leads tab ---------------- */
  .lead-card{position:relative;background:var(--paper-2);border:1px solid var(--line);border-radius:var(--screen-radius,8px);
    padding:15px 17px;transition:border-color .2s,box-shadow .2s}
  .lead-card:hover{border-color:#CBC7B6}
  .lead-card.editing{border-color:var(--green);box-shadow:0 0 0 3px var(--green-tint)}
  html[data-theme="dark"] .lead-card:hover{border-color:#39443B}

  .lead-top{display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap}
  .lead-main{flex:1 1 260px;min-width:0}
  .lead-name-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
  .lead-name{font-family:var(--font-d);font-weight:700;font-size:16px;color:var(--ink);letter-spacing:-.01em}
  .lead-hot{width:7px;height:7px;border-radius:50%;background:var(--red);flex:none;box-shadow:0 0 0 3px rgba(196,84,59,.18)}
  .lead-status{font-size:12.5px;font-weight:700;letter-spacing:0;border-radius:var(--screen-radius,4px);padding:3px 9px;white-space:nowrap}

  /* origin (read-only, the app knows it) + marketing channel (installer sets it) */
  .lead-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:9px}
  .lead-src{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;color:var(--ink-soft);
    background:var(--paper);border:1px solid var(--line);border-radius:var(--screen-radius,4px);padding:4px 9px 4px 8px;white-space:nowrap}
  .lead-src svg{width:13px;height:13px;flex:none;opacity:.72}
  .lead-chan{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);border-radius:var(--screen-radius,8px);
    padding:3px 8px 3px 9px;background:var(--paper);position:relative}
  .lead-chan-dot{width:8px;height:8px;border-radius:50%;flex:none}
  .lead-chan select{appearance:none;-webkit-appearance:none;-moz-appearance:none;border:none;background:transparent;
    color:var(--ink);font-size:11.5px;font-weight:600;cursor:pointer;font-family:inherit;padding-right:14px;outline:none}
  .lead-chan .caret{position:absolute;right:8px;font-size:9px;color:var(--muted);pointer-events:none}

  .lead-contact{display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:13.5px}
  .lead-contact a{color:var(--green);text-decoration:none;font-weight:500}
  .lead-contact a:hover{text-decoration:underline;text-underline-offset:2px}
  .lead-contact .none{color:var(--muted)}
  .lead-address{margin-top:8px;font-size:12.5px;color:var(--muted);line-height:1.4}
  .lead-note{margin-top:10px;font-size:13px;color:var(--ink-soft);line-height:1.55;
    padding:8px 12px;background:var(--paper);border-radius:var(--screen-radius,6px);border-left:2px solid var(--amber)}

  .lead-side{display:flex;flex-direction:column;align-items:flex-end;gap:10px;flex:none}
  .lead-time{font-size:11.5px;color:var(--muted);font-family:var(--font-m,monospace);white-space:nowrap}

  /* Smooth expanding editor: grid-template-rows 0fr->1fr animates height without
     a fixed pixel value, so the drawer opens cleanly whatever it contains. */
  .lead-editor{display:grid;grid-template-rows:0fr;opacity:0;margin-top:0;
    transition:grid-template-rows .34s cubic-bezier(.22,.9,.28,1),opacity .24s ease,margin-top .34s cubic-bezier(.22,.9,.28,1)}
  .lead-editor-inner{overflow:hidden;min-height:0}
  .lead-card.editing .lead-editor{grid-template-rows:1fr;opacity:1;margin-top:14px}
  .lead-ed-fields{display:flex;flex-wrap:wrap;gap:8px;padding-top:14px;border-top:1px dashed var(--line)}
  .lead-ed-input{padding:9px 11px;border:1.5px solid var(--line);border-radius:var(--btn-r,6px);font-size:13.5px;
    font-family:inherit;color:var(--ink);background:var(--paper);min-width:0;
    transition:border-color .2s,box-shadow .2s}
  .app input::placeholder,.app textarea::placeholder{color:var(--muted);opacity:1}
  .lead-ed-input::placeholder{color:var(--muted)}
  .lead-ed-input:focus{border-color:var(--green);box-shadow:0 0 0 3px var(--green-tint);outline:none}
  .lead-ed-actions{display:flex;gap:8px;align-items:center;margin-left:auto}
  @media (prefers-reduced-motion:reduce){ .lead-editor{transition:opacity .12s} }
  @media (max-width:640px){
    .lead-side{flex-direction:row;align-items:center;width:100%;justify-content:space-between}
    .lead-ed-actions{margin-left:0;width:100%;justify-content:flex-end}
  }
  .fchip{font-size:12.5px;font-weight:600;padding:7px 13px;border-radius:var(--btn-r,6px);background:var(--paper-2);border:1px solid var(--line);color:var(--muted);text-decoration:none;transition:all .15s}
  .fchip:hover{border-color:var(--green);color:var(--green)}
  .fchip.on{background:var(--ink);border-color:var(--ink);color:#fff}

  /* ============ Team ============ */
  /* Header strip: one measured band of stats, divided rather than boxed, so the
     page opens with a scoreboard instead of three floating tiles. */
  .team-hero{display:grid;grid-template-columns:repeat(4,1fr);background:var(--paper-2);
    border:1px solid var(--line);border-radius:var(--screen-radius,var(--radius));box-shadow:var(--shadow);
    padding:18px 4px;margin-bottom:18px}
  .th-item{padding:0 20px;border-left:1px solid var(--line)}
  .th-item:first-child{border-left:none}
  .th-lbl{font-size:12.5px;font-weight:600;letter-spacing:0;color:var(--muted)}
  .th-val{font-family:var(--font-d);font-size:26px;font-weight:700;letter-spacing:-.025em;line-height:1.1;margin-top:7px;color:var(--ink)}
  .th-val .th-of{font-size:14px;font-weight:500;color:var(--muted);margin-left:5px}
  .th-money{color:var(--green)}
  .th-sub{font-size:11.5px;color:var(--muted);margin-top:8px}
  /* Discrete pips beat a continuous bar here — you can count the seats left. */
  .seat-pips{display:flex;gap:5px;margin-top:11px}
  .seat-pips .pip{width:100%;max-width:26px;height:6px;border-radius:var(--screen-radius,99px);background:var(--line)}
  .seat-pips .pip.on{background:var(--green)}
  @media(max-width:860px){
    .team-hero{grid-template-columns:repeat(2,1fr);gap:18px 0;padding:18px 4px}
    .th-item:nth-child(3){border-left:none}
  }

  .team-grid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:18px;align-items:start}
  /* minmax(0,1fr), not 1fr: a bare 1fr is minmax(auto,1fr), so one long
     unbreakable string (a member email) sets the track min-content and pushes
     every card past the viewport. At 375px this blew the cards out to 469px. */
  @media(max-width:900px){.team-grid{grid-template-columns:minmax(0,1fr)}}
  .ch-row{display:flex;align-items:center;gap:9px;margin-bottom:14px}
  .ch-row h3{margin:0}
  .ch-count{font-family:var(--font-d);font-size:11.5px;font-weight:700;color:var(--muted);
    background:var(--paper);border:1px solid var(--line);border-radius:var(--screen-radius,4px);padding:1px 8px}

  /* Member rows read as a leaderboard: role-tinted avatar ring, headline metrics
     visible without expanding, and a share-of-team bar for relative standing. */
  .member-wrap{container:mb / inline-size;border-bottom:1px solid var(--line)}
  .member-wrap:last-child{border-bottom:none}
  .member-wrap.open{background:var(--paper);border-radius:var(--btn-r,6px);border-bottom-color:transparent}
  .member{display:flex;align-items:center;gap:14px;padding:14px 10px;margin:0 -10px;
    border-radius:var(--btn-r,6px);cursor:pointer;transition:background .15s;user-select:none}
  .member:hover{background:var(--paper)}
  .member-wrap.open .member{background:transparent}

  .m-av{position:relative;flex:none;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;
    background:color-mix(in srgb,var(--rc) 16%,transparent);box-shadow:0 0 0 1.5px color-mix(in srgb,var(--rc) 45%,transparent) inset}
  .m-av-in{font-family:var(--font-d);font-weight:700;font-size:15px;color:color-mix(in srgb,var(--rc) 50%,var(--ink))}
  .m-crown{position:absolute;right:-3px;bottom:-3px;width:17px;height:17px;border-radius:50%;
    background:var(--amber);color:var(--ink);display:grid;place-items:center;
    box-shadow:0 0 0 2px var(--paper-2)}

  .m-who{flex:1;min-width:0}
  .m-name{display:flex;align-items:center;gap:7px;flex-wrap:wrap;line-height:1.25}
  .m-name b{font-size:14.5px;font-weight:600;color:var(--ink)}
  .m-you{font-size:11px;color:var(--muted);background:var(--paper);border:1px solid var(--line);
    border-radius:var(--screen-radius,4px);padding:1px 7px}
  .m-mail{font-size:12px;color:var(--muted);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .m-meta{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:11.5px;color:var(--muted);flex-wrap:wrap}
  .m-meta i{width:1px;height:11px;background:var(--line);flex:none}
  /* --ink-soft is not part of the dark token set, so a fallback literal here
     rendered dark-on-dark. Use --ink, which is defined in both themes. */
  .m-meta .m-share{font-weight:700;color:var(--ink)}
  .m-bar{height:4px;border-radius:var(--screen-radius,99px);background:var(--line);overflow:hidden;margin-top:6px;max-width:320px}
  .m-bar span{display:block;height:100%;border-radius:var(--screen-radius,99px);transition:width .35s var(--ease,ease)}

  .m-role{flex:none;font-size:11px;font-weight:600;white-space:nowrap;color:color-mix(in srgb,var(--rc) 50%,var(--ink));
    background:color-mix(in srgb,var(--rc) 12%,transparent);border-radius:var(--screen-radius,4px);padding:2px 9px}
  .m-acts{flex:none;display:flex;align-items:center;gap:6px;color:var(--muted)}
  /* a name is never cut: on a narrow card it takes a second line */
  .m-name b{min-width:0;max-width:100%;overflow-wrap:anywhere}
  @container mb (max-width:440px){
    .m-meta{gap:2px 12px}
    .m-meta i{display:none}
    .member:has(.m-acts .btn.ghost){flex-wrap:wrap;row-gap:8px}
    .member:has(.m-acts .btn.ghost) .m-who{flex:1 1 60%}
    .member .m-acts:has(.btn.ghost){flex:1 1 100%;padding-left:56px}
    .member .m-acts:has(.btn.ghost) .m-chev{margin-left:auto}
  }
  .th-item{min-width:0}

  .member-detail{padding:0 10px 16px}
  .md-stats{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}
  .md-stat{background:var(--paper-2);border:1px solid var(--line);border-radius:var(--screen-radius,6px);padding:12px 8px;text-align:center}
  .md-stat b{display:block;font-family:var(--font-d);font-size:17px;font-weight:700;letter-spacing:-.02em;color:var(--ink);line-height:1.15}
  .md-stat b.good{color:var(--green)}
  .md-stat span{font-size:10.5px;color:var(--muted);display:block;margin-top:3px}
  @media(max-width:720px){.md-stats{grid-template-columns:repeat(2,1fr)}}

  .seat-note{font-size:12.5px;color:var(--muted);margin-top:16px;padding-top:14px;border-top:1px dashed var(--line)}
  .seat-note b{color:var(--green)}

  /* Invite card */
  .invite-card{position:sticky;top:18px}
  .invite-sub{color:var(--muted);font-size:13px;margin:0 0 16px;line-height:1.55}
  .role-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
  .role-opt{display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 6px;border-radius:var(--btn-r,6px);
    border:1.5px solid var(--line);background:var(--paper-2);color:var(--muted);
    font-size:12.5px;font-weight:600;cursor:pointer;transition:border-color .15s,color .15s,background .15s}
  .role-opt:hover{border-color:color-mix(in srgb,var(--rc) 55%,transparent);color:var(--ink)}
  .role-opt.on{border-color:var(--rc);color:var(--ink);background:color-mix(in srgb,var(--rc) 9%,transparent)}
  .owner-only{display:flex;gap:12px;align-items:flex-start}
  .owner-only .oo-ic{flex:none;width:36px;height:36px;border-radius:var(--screen-radius,6px);display:grid;place-items:center;
    background:var(--paper);border:1px solid var(--line);color:var(--muted)}
  .owner-only p{margin:7px 0 0;color:var(--muted);font-size:13.5px;line-height:1.55}

  /* Settings */
  .set-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:13px}
  .set-grid > .field{margin-bottom:0}
  .set-grid:has(+ .field){margin-bottom:15px}
  .set-note{font-size:12px;color:var(--muted);line-height:1.55;margin-top:12px}
  .embed-code{background:var(--ink);color:#D6E5DE;font-family:var(--font-d);font-size:12px;padding:14px;border-radius:var(--screen-radius,6px);overflow-x:auto;white-space:pre-wrap;word-break:break-all;line-height:1.6}

  .warn-card{margin-top:12px;padding:11px 13px;border-radius:var(--screen-radius,6px);font-size:12.5px;line-height:1.5;background:var(--amber-tint);color:var(--amber-ink);border:1px solid rgba(232,155,45,.4)}

  /* Pager */
  .pager{display:flex;align-items:center;justify-content:center;gap:14px;padding:11px 0 9px;font-size:12.5px;color:var(--muted);border-top:1px solid var(--line)}
  .pager .btn.disabled{opacity:.4;pointer-events:none}

  /* Toast */
  .toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,90px);background:var(--ink);color:#fff;font-size:13.5px;font-weight:500;padding:13px 18px;border-radius:var(--screen-radius,6px);box-shadow:var(--shadow-lg);z-index:200;transition:transform .32s cubic-bezier(.2,.9,.3,1.2);display:flex;align-items:center;gap:14px;max-width:calc(100vw - 36px);opacity:0}
  .toast.show{transform:translate(-50%,0);opacity:1}
  .toast button{color:var(--amber);font-weight:700;font-size:13.5px;white-space:nowrap}

  /* Skip link */
  .app .skip-link{position:fixed;top:-60px;left:12px;z-index:300;background:var(--ink);color:var(--paper-2);padding:10px 16px;border-radius:0 0 var(--btn-r,6px) var(--btn-r,6px);font-size:13.5px;font-weight:600;text-decoration:none;transition:top .2s}
  .app .skip-link:focus{top:0}
  .mini-badge{display:inline-block;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:var(--screen-radius,4px);background:var(--green-tint);color:var(--green);margin-left:4px;vertical-align:middle;letter-spacing:0}

  /* ============ Mobile ============ */
  @media (max-width:980px){
    .editor,.dash-grid,.grid-2{grid-template-columns:minmax(0,1fr)}
  }
  @media (pointer:coarse){
    .app input[type=range]{height:10px}
    .app input[type=range]::-webkit-slider-thumb{width:28px;height:28px}
    .app input[type=range]::-moz-range-thumb{width:28px;height:28px}
    /* Thumb-sized hit areas. This app gets used one-handed on a roof, and an
       audit at 375px found 15 controls under 40px tall (some at 22px). Scoped to
       coarse pointers so the desktop density is untouched. 44px is the
       accessible minimum; .sm keeps a slightly tighter 40px. */
    .app .btn{min-height:44px}
    .app .btn.sm{min-height:40px}
    .app .btn.icon{min-width:44px;min-height:44px}
    .app button.chip{min-height:36px}
    .app .fchip{min-height:38px}
    .app .member{padding-top:16px;padding-bottom:16px}
    /* Onboarding + follow-up rows are links, not buttons — give them real height */
    .app .ob-step{min-height:44px}
    .app .role-opt{min-height:42px}
    .app .tbl .t-title{display:inline-flex;align-items:center;min-height:40px}
  }
  @media (max-width:768px){
    .app{grid-template-columns:1fr}
    .input,.proj-title{font-size:16px}
    /* iPhone and iPad Safari zoom the whole page in when a field with text under 16 px gets focus, and stay zoomed.
       -webkit-touch-callout exists only there, so this reaches only those phones: every field, including the compact
       ones in tables and dialogs, gets 16 px text on them; Android and desktops keep the sizes above. */
    @supports (-webkit-touch-callout:none){
      input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),select,textarea{font-size:max(16px,1em)}
    }
    /* Bottom nav (option A): a tidy single row of the 4 primary tabs + a "More"
       button that opens a bottom sheet with the rest. No cramming 9 tabs.
       --mnav-h is the bar's own content height (icons+labels+its padding,
       measured, not counting the home-indicator inset) — a couple of extra
       px above the raw measurement so the row sits with a little breathing
       room instead of pressed right against the inset. Anything that needs
       to clear the bar (the page's own bottom padding, a toast) adds
       env(safe-area-inset-bottom) to this same number rather than guessing
       at a second, easily-stale constant. */
    :root{--mnav-h:66px}
    .sidebar{
      position:fixed;inset:auto 0 0 0;height:auto;z-index:60;
      flex-direction:row;align-items:stretch;
      padding:8px 6px calc(env(safe-area-inset-bottom) + 8px);
      border-top:1px solid rgba(255,255,255,.14);
    }
    .logo,.side-foot{display:none}
    .nav{display:grid;grid-template-columns:repeat(5,1fr);gap:3px;flex:1}
    .nav-g{display:contents}
    .nav .nav-secondary,.app .nav-h{display:none}         /* secondary tabs live in the sheet */
    .more-g{display:flex;flex-direction:column;gap:2px}
    .app .more-h{padding:12px 14px 4px;font-size:12.5px;font-weight:600;color:var(--muted)}
    .nav a,.nav-more{
      display:flex;flex-direction:column;gap:4px;line-height:1;min-width:0;
      font-size:10.5px;font-weight:600;padding:8px 2px;border-radius:var(--btn-r,6px);
      align-items:center;justify-content:center;white-space:nowrap;
    }
    .nav a svg,.nav-more svg{width:21px;height:21px}
    .nav-more{background:none;border:none;color:var(--white-dim);cursor:pointer;font-family:inherit}
    .nav-more.active{background:var(--white-line);color:#fff}
    /* backdrop + sheet */
    .more-backdrop{display:block;position:fixed;inset:0;z-index:65;background:rgba(10,20,15,.5);
      opacity:0;pointer-events:none;transition:opacity .25s}
    .more-backdrop.open{opacity:1;pointer-events:auto}
    .more-sheet{display:flex;flex-direction:column;gap:2px;position:fixed;left:0;right:0;bottom:0;z-index:70;
      background:var(--ink);border-top:1px solid rgba(255,255,255,.14);border-radius:var(--screen-radius,8px 18px 0 0);
      padding:8px 10px calc(12px + env(safe-area-inset-bottom));
      /* closed it is hidden once it has slid away, not only out of sight: its links took the keyboard's focus while nobody saw them */
      transform:translateY(110%);visibility:hidden;transition:transform .34s cubic-bezier(.22,.9,.28,1),visibility 0s .34s;
      box-shadow:0 -14px 40px -12px rgba(0,0,0,.5)}
    .more-sheet.open{transform:translateY(0);visibility:visible;transition:transform .34s cubic-bezier(.22,.9,.28,1),visibility 0s}
    .more-grab{display:flex;justify-content:center;align-items:center;height:30px;margin:-6px -10px 2px;touch-action:none;cursor:grab}
    .more-grip{width:44px;height:5px;border-radius:var(--screen-radius,99px);background:rgba(255,255,255,.34)}
    .more-sheet{max-height:calc(100dvh - 24px - env(safe-area-inset-top,0px));overflow-y:auto;overscroll-behavior:contain}
    @media (prefers-reduced-motion: reduce){.more-sheet,.more-sheet.open,.more-backdrop{transition:none}}
    .more-sheet a{display:flex;align-items:center;gap:14px;padding:14px 14px;border-radius:var(--btn-r,6px);
      color:var(--white-dim);font-size:15px;font-weight:500;text-decoration:none}
    .more-sheet a svg{width:20px;height:20px;flex:none;opacity:.9}
    .more-sheet a.active{background:var(--amber);color:var(--on-amber)}
    .more-sheet a.active svg{opacity:1}
    /* account footer inside the sheet: profile, theme toggle, sign out */
    .more-foot{display:flex;flex-direction:column;gap:2px;margin-top:6px;padding-top:8px;border-top:1px solid rgba(255,255,255,.12)}
    .more-foot-profile{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:var(--btn-r,6px);text-decoration:none;color:#fff}
    .more-foot-profile .avatar{width:34px;height:34px;border-radius:50%;background:var(--white-line);display:grid;place-items:center;font-size:12.5px;font-weight:600;color:#fff;object-fit:cover;flex:none}
    .more-foot-profile .who b{display:block;font-size:14px;font-weight:600;color:#fff;line-height:1.2}
    .more-foot-profile .who span{font-size:12px;color:var(--white-dim)}
    .more-sheet .side-theme,.more-sheet .reset-link{display:flex;align-items:center;gap:14px;width:100%;justify-content:flex-start;text-align:left;padding:14px;border-radius:var(--btn-r,6px);background:none;border:none;font-size:15px;font-weight:500;cursor:pointer;font-family:inherit;color:var(--white-dim)}
    .more-sheet .side-theme svg{width:20px;height:20px;flex:none;opacity:.9}
    .more-sheet .reset-link{color:#E88E7A}
    .more-sheet a.more-admin{color:var(--amber);font-weight:600}
    .more-sheet a.more-admin svg{opacity:1}
    .view{padding:18px 16px calc(var(--mnav-h) + env(safe-area-inset-bottom) + 20px)}
    .filters .input{width:100%}
    .proj-title{width:170px;font-size:18px}
    /* Otherwise a save/copy toast lands behind the bottom nav instead of
       above it — the one other fixed-bottom element on the page. */
    .toast{bottom:calc(var(--mnav-h) + env(safe-area-inset-bottom) + 14px)}
  }

  /* Touch targets. A thumb needs about 40px; these controls were 30-32px tall. Buttons grow; links that sit
     inside a line of text keep their look and get a larger hit area instead (the invisible ::after). */
  @media (max-width:760px),(pointer:coarse){
    .app .dx-btn,.app .btn.sm,.app .btn.ghost,.app .st-nav-i,.app .pv-tab,.app .ld-tab,.app .doc-todo-act,.app .seg2 button,
    .app .dx-tabs button,.app .dx-tabs a,.app .doc-pill,.app .ld-reach,.app .doc-who{min-height:40px}
    .app .row-acts .btn.icon{min-width:38px;min-height:38px}
    .app .demo-cta,.app .sample-cta,.app .dx-move-title,.app .dx-ph-job-t,.app .dx-job-title,.app .dx-phone,.app .q-tbl .t-title,.app .q-wf-next,.app .dx-link{position:relative}
    .app .demo-cta::after,.app .sample-cta::after,.app .dx-move-title::after,.app .dx-ph-job-t::after,.app .dx-job-title::after,.app .dx-phone::after,.app .q-tbl .t-title::after,.app .q-wf-next::after,.app .dx-link::after{content:"";position:absolute;inset:-10px -6px}
  }

  /* ---------- the VoltMira brand (December 2026): one look with the consumer site ---------- */
  .main{background:var(--ground)}
  .app h1,.app h2{letter-spacing:-.022em}
  .card h3{font-size:14px;font-weight:600;color:var(--ink-soft);margin-bottom:14px}
  .tbl th{font-size:12.5px;color:var(--ink-soft)}
  /* a quiet hairline lift for things that float over the page (menus, sheets, popovers); cards stay flat */
  .btn,.btn-amber,.btn-green{box-shadow:none}

  /* ---------- the shell in the brand: a white sidebar, as the consumer site has a white bar (the logo on white, never on a band) ----------
     The sidebar was drawn for a dark ground with white tints; here those tints are redefined on it, so every rule inside follows. The page
     you are on is ink and bold with a rule on its edge; amber is kept for the one key action of a page (New quote, Send the offer). */
  .sidebar,.more-sheet{--white-dim:var(--ink-soft);--white-faint:var(--muted);--white-line:rgba(16,40,29,.07);background:var(--paper-2);color:var(--ink)}
  .sidebar{border-right:1px solid var(--line)}
  html[data-theme="dark"] .sidebar,html[data-theme="dark"] .more-sheet{--white-dim:rgba(237,242,236,.74);--white-faint:rgba(237,242,236,.58);--white-line:rgba(237,242,236,.08);background:var(--paper-2);color:var(--ink)}
  .logo{background:transparent;border-bottom:1px solid var(--line);margin:0 -14px 14px}
  /* at night the logo's two words turn light on the dark ground (lib/Logo.jsx), with no light band or plate behind them */
  html[data-theme="dark"] .app{--logo-volt:#EDF2EC;--logo-mira:#3FAE6A}
  /* a chosen filter, chip or toggle is filled with ink by day; at night that would be a light patch, so it is a raised dark tile instead */
  html[data-theme="dark"] .fchip.on,html[data-theme="dark"] .app .dx-mfilter button.on,html[data-theme="dark"] .supbrowser-chip.on,
  html[data-theme="dark"] .app .pk-base .btn.on,html[data-theme="dark"] .pv-fchip.on,html[data-theme="dark"] .pv-seg button.on{
    background:#22352B !important;border-color:#2E4236 !important;color:#fff !important}
  html[data-theme="dark"] .toast,html[data-theme="dark"] .pv-toast,html[data-theme="dark"] .supbrowser-cmpbar{background:#22352B;color:#fff}
  /* a field the browser filled in keeps the app's colours, not the browser's blue */
  .app input:-webkit-autofill,.app input:-webkit-autofill:hover,.app input:-webkit-autofill:focus{-webkit-text-fill-color:var(--ink);-webkit-box-shadow:0 0 0 1000px var(--paper-2) inset;caret-color:var(--ink);transition:background-color 9999s}
  .nav a{position:relative;color:var(--ink-soft)}
  .nav a svg{opacity:.7}
  .nav a:hover{background:var(--paper);color:var(--ink)}
  .nav a.active{background:var(--paper);color:var(--ink);font-weight:600}
  .nav a.active svg{opacity:1}
  .nav a.active::before{content:"";position:absolute;left:-14px;top:7px;bottom:7px;width:3px;background:var(--ink)}
  .app .side-search{color:var(--ink-soft);background:var(--paper);border:1px solid var(--line)}
  .app .side-search:hover,.app .side-search:focus-visible{background:var(--paper-2);border-color:var(--ink-soft);color:var(--ink)}
  .app .side-search kbd{border-color:var(--line);background:var(--paper-2);color:var(--muted)}
  .side-card{background:var(--paper);border:1px solid var(--line)}
  .profile{background:var(--paper)}
  .profile .who b,.sp-tx b{color:var(--ink)}
  .side-plan:hover,.side-credits:hover{background:var(--paper-2)}
  .side-plan:hover .sp-go,.side-credits:hover .sp-go{color:var(--ink)}
  .side-theme{background:var(--paper);border:1px solid var(--line)}
  .side-theme:hover{color:var(--ink);background:var(--paper-2);border-color:var(--ink-soft)}
  .side-acts .reset-link{border-color:var(--line)}
  .reset-link:hover{color:var(--ink);background:var(--paper)}
  .side-admin{color:var(--amber-ink)}
  /* the phone: a white bar along the bottom, the page you are on marked by a rule along its top edge */
  @media (max-width:768px){
    .sidebar{border-right:0;border-top:1px solid var(--line)}
    .nav a.active::before{left:24%;right:24%;top:-8px;bottom:auto;width:auto;height:3px}
    .nav-more.active{background:var(--paper);color:var(--ink)}
    .more-backdrop{background:rgba(16,40,29,.38)}
    .more-sheet{border-top:1px solid var(--line);border-radius:var(--screen-radius,8px 8px 0 0);box-shadow:0 -18px 44px -22px rgba(16,40,29,.45)}
    .more-grip{background:var(--line)}
    .more-sheet a.active{background:var(--paper);color:var(--ink);font-weight:600}
    .more-foot{border-top:1px solid var(--line)}
    .more-foot-profile,.more-foot-profile .who b{color:var(--ink)}
    .more-foot-profile .avatar{background:var(--paper);color:var(--ink);border:1px solid var(--line)}
    .more-sheet .reset-link{color:var(--red)}
    .more-sheet a.more-admin{color:var(--amber-ink)}
  }

  /* ---------- the shared small parts (Batch 5): one look, so pages stop drawing their own ----------
     A tag (components/ui/Tag.jsx): a short label on a quiet fill, square on screen (4px corners in print), never capitals. Tones say what it
     means: quiet (default), ok (done, paid, connected), warn (waiting, due), bad (late, refused), info (neutral fact).
     A state (components/ui/State.jsx): a coloured word with a thin rule on its left, as the consumer site's verdicts.
     A table head is .tbl th above; a card is .card / .dx-card (8px, hairline, flat); a form row is .field. */
  .app .vm-tag{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:var(--screen-radius,4px);border:1px solid var(--line);
    background:var(--paper);color:var(--ink-soft);font-family:var(--font-b);font-size:12px;font-weight:600;line-height:1.45;
    font-style:normal;letter-spacing:0;text-transform:none;white-space:nowrap;font-variant-numeric:tabular-nums;vertical-align:baseline}
  /* the tint is laid over the card's own ground, so a tag reads the same on a chosen row as on a plain one */
  .app .vm-tag.ok{background:linear-gradient(var(--green-tint),var(--green-tint)) var(--paper-2);border-color:transparent;color:var(--green)}
  .app .vm-tag.warn{background:linear-gradient(var(--amber-tint),var(--amber-tint)) var(--paper-2);border-color:transparent;color:var(--amber-ink)}
  .app .vm-tag.bad{background:linear-gradient(var(--red-tint),var(--red-tint)) var(--paper-2);border-color:transparent;color:var(--red)}
  .app .vm-tag.info{background:linear-gradient(var(--blue-tint),var(--blue-tint)) var(--paper-2);border-color:transparent;color:var(--blue)}
  .app .vm-tag.outline{background:transparent;border-color:currentColor}
  .app .vm-tag + .vm-tag{margin-left:4px}
  .app .vm-state{display:inline-block;padding:1px 0 1px 9px;border-left:3px solid currentColor;font-weight:600;line-height:1.35;color:var(--ink-soft)}
  .app .vm-state.ok{color:var(--green)}
  .app .vm-state.warn{color:var(--amber-ink)}
  .app .vm-state.bad{color:var(--red)}
  .app .vm-state.info{color:var(--blue)}
`;

export default function AppTheme() {
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}
