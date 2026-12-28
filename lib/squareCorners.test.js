// lib/squareCorners.test.js: the corners on every served page: the homepage, the site pages, the offer check, My VoltMira, the client
// pages and the installer app. Three shapes, by what a thing does (the user, 2026-12-26: "all the buttons make them this shape not the
// brutally square", and switches "make them round again on each and every page"):
//   what you press or type into (a button, a tab, a field): var(--btn-r,6px); a box around a row of tabs is 2px more;
//   a switch and a slider's track: fully round, 999px;
//   what only holds something (a card, a window, a table, a photo, a tag): square, since 2026-12-24.
// Four pages are an exception: the dashboard with its client map, which the user picked on 2026-12-27 as it looked before the corners
// were squared, slightly rounded, and the Contacte and Oferte pages and the offer editor, picked from drawings with the same corners on
// 2026-12-28. Their cards, tiles and tags use the sizes they name at the top of their stylesheets (DASH below); the phone drawn beside the
// editor's steps, with the client's page in it, keeps a phone's round corners (ROUND_KEPT).
// A true circle (50%: a dot, a knob, a map pin) is a circle. In the files that also reach a PDF or a printed page a square corner is
// written var(--screen-radius, its old value), where --screen-radius is 0 on a screen only, so the PDFs keep their own corners. The offer
// PDF's sheet, the invoices, the PDF and e-mail builders under app/api and the logo tile are left as they are, and logos, avatars and
// initials tiles keep their shape (ROUND_KEPT). The archived homepages (v7 to v19, /concepts) are not served.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const rel = (p) => relative(ROOT, p).split(sep).join("/");
const read = (r) => readFileSync(join(ROOT, r), "utf8");

function walk(dir, re) {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && re.test(d.name) && !/\.test\.(js|mjs)$/.test(d.name))
    .map((d) => rel(join(d.parentPath ?? d.path, d.name)));
}

// a document that keeps its own corners: the offer PDF's sheet, never on a screen; app/api builds PDFs and e-mails
const DOCUMENTS = new Set(["app/p/[code]/PrintSheet.jsx"]);
// the files whose corners also reach a PDF or a printed page: each keeps its old corner behind var(--screen-radius, ...)
const PRINT_KEPT = new Set(["app/(app)/AppTheme.jsx", "app/(app)/dx.css", "app/(app)/portfolios/portfolio.css",
  "app/(app)/portfolios/[id]/report/report.css", "app/d/[token]/deal.css", "app/p/[code]/proposal.css", "public/verify/label.css",
  "lib/labelCss.js", "components/SingleLineDiagram.jsx", "app/(app)/projects/[id]/LegalDocsModal.jsx",
  "app/(app)/projects/[id]/invoice/page.jsx", "app/(app)/fees/invoice/[id]/page.jsx"]);
// the files that define the switch themselves (the diagram, the contracts and the two invoices are always inside AppTheme's pages)
const SWITCH = ["app/(app)/AppTheme.jsx", "app/(app)/dx.css", "app/(app)/portfolios/portfolio.css", "app/(app)/portfolios/[id]/report/report.css",
  "app/d/[token]/deal.css", "app/p/[code]/proposal.css", "public/verify/label.css"];
// the logo tile, never squared
const LOGO = [["components/BootSplash.jsx", ".vm-boot-tile"], ["lib/Logo.jsx", "borderRadius"]];
// logos, avatars and initials tiles keep their shape (the user, 2026-12-24 evening: "logos dont make square"): a person is a circle,
// a project or client a rounded square (lib/Avatar.jsx says why the two differ), a company logo and the plate behind VoltMira's logo
// their small corner. [file, text on the corner's line, the corner it must have]
const ROUND_KEPT = [
  ["app/(app)/projects/[id]/editor.css", ".app .eb-phone { flex: 1;", "34px"],
  ["app/(app)/projects/[id]/editor.css", ".app .eb-screen { position: relative;", "26px"],
  ["app/(app)/AppTheme.jsx", "    width:36px;height:36px;border-radius:50%;flex:none;", "50%"],
  ["app/(app)/AppTheme.jsx", ".m-av{", "50%"],
  ["app/(app)/AppTheme.jsx", ".m-crown{", "50%"],
  ["app/(app)/AppTheme.jsx", ".more-foot-profile .avatar{width:34px", "50%"],
  ["app/(app)/profile/ProfileForm.jsx", "<img src={avatar} alt=\"\" style={{ width: 58, height: 58,", "\"50%\""],
  ["app/(app)/profile/ProfileForm.jsx", "<span style={{ width: 58, height: 58,", "\"50%\""],
  ["app/(app)/studio/monitoring/page.jsx", ".mn-avatar{", "50%"],
  ["app/(app)/activity/activity.css", "width: 18px; height: 18px;", "50%"],
  ["app/(app)/activity/activity.css", "width: 30px; height: 30px;", "50%"],
  ["lib/Avatar.jsx", "fontSize: Math.round(size * 0.36),", "Math.min(8, Math.round(size * 0.28))"],
  ["app/(app)/studio/hub.css", "width: 38px; height: 38px;", "6px"],
  ["app/(app)/settings/settings.css", ".app .st-logo {", "6px"],
  ["app/estimate/[slug]/estimate.css", ".ep-logo {", "6px"],
  ["app/p/[code]/proposal.css", "height: 42px; padding: 6px 10px;", "6px"],
  ["app/(legal)/legal.css", "padding: 4px 14px 4px 5px;", "12px"],
  ["app/reset-password/page.jsx", ".rp-logo{", "12px"],
];
const roundKept = (f, line) => ROUND_KEPT.some(([rf, bit]) => f === rf && line.includes(bit));

// the dashboard's own corners, by name: a card, a tile inside it, a tag, a bar; a sheet has its card's corner on top only, and the
// first of a row of tiles its row's corner on the left
const DASH = new Set(["app/(app)/dashboard/dashboard.css", "app/(app)/dashboard/map/map.css", "app/(app)/leads/contacts.css", "app/(app)/projects/offers.css",
  "app/(app)/projects/[id]/editor.css"]);
const DASH_CORNER = /^var\(--db-(card|in|tag|bar)\)$|^var\(--db-card\) (var\(--db-card\) 0 0|0 0 var\(--db-card\))$/;

const SERVED = [
  ...walk("app", /\.(css|jsx?|mjs)$/).filter((f) => !f.startsWith("app/api/") && !DOCUMENTS.has(f)),
  ...walk("components", /\.(css|jsx?|mjs)$/),
  ...["public/vm", "public/verify", "public/landing/v20"].flatMap((d) => walk(d, /\.css$/)),
  "lib/preparingTab.js", "lib/Avatar.jsx", "lib/Logo.jsx", "lib/labelCss.js",
];

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
const CSS_RADIUS = /(?<![\w-])(?:-webkit-|-moz-)?border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius\s*:\s*([^;{}"'`]+)/g;
const JSX_RADIUS = /(?<![\w$])borderRadius\s*:\s*([^,}\n]+)/g;

const BTN = "var(--btn-r,6px)", TABS = `calc(${BTN} + 2px)`, ROUND = "999px";
const pressed = (v) => v === BTN || v === TABS || v === ROUND || v === `0 0 ${BTN} ${BTN}`; // the last: "Skip to content", hung from the top edge
const square = (v) => /^(0(px)?\s*)+$/.test(v) || /^(none|unset|initial|inherit)$/.test(v);
function verdict(file, raw) {
  const v = raw.replace(/\s*!important\s*$/, "").replace(/\\n.*$/s, "").trim();
  if (square(v) || v === "50%" || pressed(v)) return null;
  if (DASH_CORNER.test(v)) return DASH.has(file) ? null : "the dashboard's corner outside the dashboard";
  if (v.startsWith("var(--screen-radius,")) return PRINT_KEPT.has(file) ? null : "a print-kept corner in a file that never prints";
  return "rounded";
}

test("the scan reads the served style sources (a moved folder must not make the rule pass by reading nothing)", () => {
  for (const f of ["app/(app)/AppTheme.jsx", "public/landing/v20/home20.css", "public/landing/v20/app.css", "public/vm/my.css",
    "public/verify/verify.css", "app/p/[code]/proposal.css", "app/login/page.jsx", "components/SiteDesigner.css"]) {
    assert.ok(SERVED.includes(f), f);
  }
  assert.ok(SERVED.length > 300, `only ${SERVED.length} files`);
  assert.ok(!SERVED.some((f) => /public\/landing\/v(7|8|9|1\d)\//.test(f) || f.startsWith("public/concepts/")), "the archived pages stay out");
});

test("every corner on a served page is one of the three shapes: the button corner, fully round, or square (a printed page keeps its own)", () => {
  const bad = [];
  // frame.css is generated from the older stylesheets (scripts/v20-frame-css.mjs) and squares their corners later in the same file:
  // the cascade test below reads it in order
  for (const f of SERVED.filter((x) => x !== "public/landing/v20/frame.css")) {
    const text = stripComments(read(f));
    const lines = text.split("\n");
    const at = (i) => text.slice(0, i).split("\n").length;
    for (const m of text.matchAll(CSS_RADIUS)) {
      const line = lines[at(m.index) - 1];
      if (LOGO.some(([lf, bit]) => f === lf && line.includes(bit)) || roundKept(f, line)) continue;
      const why = verdict(f, m[1]);
      if (why) bad.push(`${f}:${at(m.index)}  ${why}  ${m[0].trim().slice(0, 90)}`);
    }
    if (!/\.(jsx?|mjs)$/.test(f)) continue;
    for (const m of text.matchAll(JSX_RADIUS)) {
      if (LOGO.some(([lf]) => f === lf) || roundKept(f, lines[at(m.index) - 1])) continue;
      const v = m[1].trim();
      if (PRINT_KEPT.has(f) && /^"var\(--screen-radius$/.test(v)) continue; // the comma inside var() ends the match
      if (v === `"${BTN.split(",")[0]}`) continue; // "var(--btn-r,6px)": the comma inside var() ends the match
      if (!/^(0|"0"|'0'|"50%"|'50%')$/.test(v)) bad.push(`${f}:${at(m.index)}  rounded  borderRadius: ${v.slice(0, 60)}`);
    }
  }
  assert.deepEqual(bad, []);
});

// button-like names that are rightly square: a number inside a tab, a field inside a box that has the corner itself, a text box that fills
// its square panel, the line under a menu word
const NOT_PRESSED = new Set([".pv-tab-n", ".field .pf-row input", ".app .sd-tab-n", ".pvp textarea", ".nv-btn::after"]);

test("nothing named like a button, a tab or a field is square", () => {
  const bad = [];
  for (const f of SERVED.filter((x) => x !== "public/landing/v20/frame.css")) {
    for (const [sel, prop, val] of decls(cssOf(f))) {
      if (!/(^|-)border-radius$/.test(prop) || !(square(val) || val.startsWith("var(--screen-radius"))) continue;
      const last = sel.replace(/::?[\w-]+(\([^)]*\))?/g, "").split(/[\s>+~]+/).pop();
      if (/(btn|button|input|select|textarea|summary|\btab)\b/i.test(last) && !NOT_PRESSED.has(sel)) bad.push(`${f}: ${sel} is ${val}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("each part of the product draws its main button and its field with the button corner", () => {
  const MAIN = [
    ["app/(app)/AppTheme.jsx", [".btn", ".input", ".nav a", ".check", ".fchip"]],
    ["app/(app)/dx.css", [".app .dx-btn", ".app .dx-new", ".app .dx-find", ".app .dx-search", ".app .dx-tabs button"]],
    ["app/(app)/dashboard/dashboard.css", [".app .dx-map", ".app .dx-mfilter button"]],
    ["app/(app)/dashboard/map/map.css", [".app .cm-tabs button", ".app .cm-add", ".app .cm-do", ".app .cm-x"]],
    ["app/(app)/leads/contacts.css", [".app .ct-b", ".app .ct-n", ".app .cts-find", ".app .ct-own input", ".app .ct-said button"]],
    ["app/(app)/projects/offers.css", [".app .ofs .of-sort select"]],
    ["components/newOffer.css", [".app .no-win .no-t"]],
    ["public/landing/v20/home20.css", [".btn", ".go", ".dxf-in", ".acc-in"]],
    ["public/landing/v20/app.css", [".btn", ".inp", ".lang-btn", ".burger", ".pk", ".demo-card"]],
    ["public/vm/my.css", [".btn", ".btn-lg", ".inp", ".si-inp", ".si .btn.si-go", ".si .si-google"]],
    ["public/vm/save.css", [".vms-btn", ".vms-inp"]],
    ["app/login/page.jsx", [".btn", ".field input", ".icon-btn", ".lng-btn"]],
    ["app/reset-password/page.jsx", [".rp-btn", ".rp-pw"]],
    ["app/estimate/[slug]/estimate.css", [".ep-btn", ".ep-input"]],
    ["app/p/[code]/proposal.css", [".pp-btn", ".pp-input", ".pp-pill"]],
    ["app/offer-preview/[id]/preview.css", [".ovp-pdf", ".ovp-save"]],
    ["app/pay/[token]/pay.css", [".pay-btn", ".pay-copy", ".pay-print"]],
    ["app/s/[token]/report.css", [".sr-field input", ".sr-photo"]],
    ["components/SiteDesigner.css", [".app .sd-btn", ".app .sd-tool", ".app .sd-select"]],
  ];
  for (const [f, sels] of MAIN) {
    const all = decls(cssOf(f)).filter(([, prop]) => prop === "border-radius");
    for (const sel of sels) {
      const mine = all.filter(([s]) => s === sel);
      assert.ok(mine.length, `${f}: ${sel} has a corner`);
      for (const [, , val] of mine) assert.equal(val, BTN, `${f}: ${sel}`);
    }
  }
});

test("the dashboard's own corners are small, and the same on its map and on the Contacte and Oferte pages", () => {
  const sizes = (f) => Object.fromEntries(decls(read(f)).filter(([, prop]) => prop.startsWith("--db-")).map(([, prop, val]) => [prop, val]));
  const [page, ...others] = [...DASH].map(sizes);
  assert.deepEqual(page, { "--db-card": "8px", "--db-in": "6px", "--db-tag": "4px", "--db-bar": "2px" });
  for (const like of others) { assert.ok(like["--db-card"], "names its corners"); for (const [k, v] of Object.entries(like)) assert.equal(v, page[k], k); }
  // the page unsets the switch that squares the shared cards and tags, for itself alone
  const unset = SERVED.filter((f) => /--screen-radius:\s*initial/.test(read(f)));
  assert.deepEqual(unset, ["app/(app)/dashboard/dashboard.css"]);
});

test("a switch is round, and so is a slider's track; there is one switch, shared by every page", () => {
  const theme = decls(cssOf("app/(app)/AppTheme.jsx"));
  const of = (sel) => theme.filter(([s, prop]) => s === sel && prop === "border-radius").map(([, , v]) => v);
  assert.deepEqual(of(".toggle-pill"), [ROUND]);
  assert.deepEqual(of(".toggle-pill::after"), ["50%"], "its knob");
  assert.deepEqual(of(".app input[type=range]"), [ROUND]);
  assert.deepEqual(of(".app input[type=range]::-webkit-slider-thumb"), ["50%"]);
  // no page redraws the switch with a corner of its own
  const redrawn = SERVED.filter((f) => f !== "app/(app)/AppTheme.jsx" && /\.toggle-pill[^{,]*\{[^}]*border-radius/.test(read(f)));
  assert.deepEqual(redrawn, []);
});

test("logos, avatars and initials tiles keep their shape: a person round, a project or client a rounded square, a logo its corner", () => {
  for (const [f, bit, want] of ROUND_KEPT) {
    const lines = read(f).split("\n").filter((l) => l.includes(bit));
    assert.equal(lines.length, 1, `${f}: one line holds ${bit}`);
    const m = lines[0].match(/border-radius\s*:\s*([^;}]+)|borderRadius\s*:\s*(.+?)(?:,\s*\w+\s*:|\s*\}\})/);
    assert.ok(m, `${f}: a corner on the line with ${bit}`);
    assert.equal((m[1] ?? m[2]).trim(), want, `${f}: ${bit}`);
  }
});

test("the files that reach a PDF switch their corners off only on a screen, and nothing else uses the switch", () => {
  for (const f of SWITCH) assert.match(read(f), /@media screen\{:root\{--screen-radius:0\}/, f);
  assert.equal(read("lib/labelCss.js").includes("@media screen{:root{--screen-radius:0}}"), true, "lib/labelCss.js is label.css (node scripts/sync-label-css.mjs)");
  const strays = SERVED.filter((f) => read(f).includes("var(--screen-radius") && !PRINT_KEPT.has(f));
  assert.deepEqual(strays, []);
  // the PDF is printed with print media: a screen-only rule never reaches it
  assert.doesNotMatch(read("lib/renderProposalPdf.js"), /emulateMediaType\(\s*["']screen/);
});

/** The CSS of a style source: a stylesheet as it is, or the CSS strings written inside a component. */
function cssOf(f) {
  const t = read(f);
  return /\.css$/.test(f) ? t : [...stripComments(t).matchAll(/`([^`]*)`/g)].map((m) => m[1]).filter((x) => /\{[^{}]*:[^{}]*\}/.test(x)).join("\n").replace(/\$\{[^}]*\}/g, "0");
}

/** A stylesheet as [selector, property, value, important] in source order, at-rules flattened (a later rule wins across them). */
function decls(css) {
  const out = [];
  const s = stripComments(css);
  let depth = 0, start = 0;
  const stack = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "{") { stack.push(s.slice(start, i).trim()); start = i + 1; depth++; }
    else if (c === "}") {
      const body = s.slice(start, i);
      const sel = stack.pop();
      if (sel && !sel.startsWith("@")) {
        for (const d of body.split(";")) {
          const k = d.indexOf(":");
          if (k < 0) continue;
          const prop = d.slice(0, k).trim(), val = d.slice(k + 1).trim();
          const important = /!important\s*$/.test(val);
          for (const one of sel.split(/,(?![^()]*\))/).map((x) => x.trim()).filter(Boolean)) {
            out.push([one, prop, val.replace(/\s*!important\s*$/, ""), important]);
          }
        }
      }
      start = i + 1; depth--;
    }
  }
  return out;
}

/** The last corner each selector ends with across a page's stylesheets, in load order, with its tokens resolved. */
function finalCorners(files) {
  const all = files.flatMap((f) => decls(read(f)).map((d) => [...d, f]));
  const tokens = new Map();
  for (const [, prop, val, imp] of all) if (prop.startsWith("--r-")) tokens.set(prop, val); // last definition wins
  const last = new Map();
  for (const [sel, prop, val, imp, f] of all) {
    if (!/(^|-)border(-[a-z]+)*-radius$/.test(prop) || prop.startsWith("--")) continue;
    const prev = last.get(sel);
    if (prev && prev.imp && !imp) continue; // an !important corner holds against a later plain one
    last.set(sel, { val, imp, f });
  }
  const resolve = (v) => v.replace(/var\((--r-[\w-]+)\)/g, (m, t) => tokens.get(t) ?? m);
  return [...last].map(([sel, { val, f }]) => [sel, resolve(val), f]);
}

test("the site pages end with the three shapes in the browser's own order: v20/app.css settles the older stylesheets they load", () => {
  const pages = ["landing-v20", "page-about", "page-discover", "page-faq", "page-insights", "page-methodology", "page-sitemap", "page-sun", "verify"];
  const bad = [];
  for (const p of pages) {
    const html = read(`app/_landing/${p}.html`);
    const sheets = [...html.matchAll(/<link[^>]+href="(\/[^"?]+\.css)[^"]*"/g)].map((m) => "public" + m[1]);
    assert.ok(sheets.length >= 3, p);
    for (const [sel, val, f] of finalCorners(sheets)) {
      if (square(val) || val === "50%" || val.startsWith("var(--screen-radius,") || pressed(val)) continue;
      bad.push(`${p}: ${sel} ends ${val} (${f})`);
    }
    const ends = new Map(finalCorners(sheets).map(([sel, val]) => [sel, val]));
    for (const sel of p === "landing-v20" ? [".btn", "#siteNav .btn", "#siteNav .lang-btn", "#siteNav .burger"] : [".btn", ".lang-btn", ".burger"]) {
      assert.equal(ends.get(sel), BTN, `${p}: ${sel}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("a map's zoom buttons are one button-cornered box over Leaflet's own stylesheet, and its pop-ups are square, on the site and in the app", () => {
  for (const [f, root] of [["public/landing/v20/app.css", "body"], ["app/(app)/AppTheme.jsx", "\\.app"]]) {
    assert.match(read(f), new RegExp(`${root} \\.leaflet-bar a,[^{]*${root} \\.leaflet-popup-content-wrapper[^{]*\\{border-radius:0\\}`), f);
    assert.match(read(f), new RegExp(`${root} \\.leaflet-bar\\{border-radius:var\\(--btn-r,6px\\);overflow:hidden\\}`), f);
  }
});
