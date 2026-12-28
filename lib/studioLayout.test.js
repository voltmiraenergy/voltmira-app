// lib/studioLayout.test.js: what keeps Studio's pages from overlapping or losing their shapes on a phone, a tablet and a laptop
// (2026-12-24: every page looked at from 360 to 1440 px in Romanian, English and Russian). Each test names a rule that was missing
// or beaten once, so a later change cannot quietly bring the fault back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (r) => readFileSync(join(ROOT, r), "utf8").replace(/\r\n/g, "\n");
const files = (dir, re) => readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && re.test(d.name) && !/\.test\./.test(d.name))
  .map((d) => join(d.parentPath ?? d.path, d.name));
const THEME = read("app/(app)/AppTheme.jsx");
const BUILDER = read("app/(app)/projects/[id]/builder.css");

test("a button's own border, ground and colour win over the app's reset", () => {
  // one class plus one element beat every one-class button style, so 27 kinds of buttons showed as plain words
  assert.match(THEME, /:where\(\.app\) button\{border:none;background:none;color:inherit\}/);
  const heavy = THEME.match(/^\s*\.app button\{[^}]*\}/gm) || [];
  for (const rule of heavy) assert.doesNotMatch(rule, /border|background|color/, rule.trim());
});

test("text fields, lists and dates share one height, and a hint that is too long ends in dots", () => {
  assert.match(THEME, /\.input:where\(:not\(textarea\)\)\{line-height:1\.3\}/);
  assert.match(THEME, /\.input:where\(\[type=date\][^)]*\)\{padding-top:9px;padding-bottom:9px\}/);
  assert.match(THEME, /\.app input:placeholder-shown,\.app select\{text-overflow:ellipsis\}/);
});

test("only a status chip one can press grows for a thumb", () => {
  assert.match(THEME, /\.app button\.chip\{min-height:36px\}/);
  assert.doesNotMatch(THEME, /\.app \.chip\{min-height/);
});

test("a table for screen readers sits in a hidden box, never hidden itself: a table keeps its words' width and widens the page", () => {
  const found = [];
  for (const f of [...files("app", /\.jsx$/), ...files("components", /\.jsx$/)]) {
    if (/<table[^>]*className="[^"]*\b(sr|sr-only|vh)\b/.test(readFileSync(f, "utf8"))) found.push(f);
  }
  assert.deepEqual(found, []);
});

test("the offer editor: no step's name and no figure of the offer is ever cut short", () => {
  const frame = read("app/(app)/projects/[id]/editor.css");
  for (const sel of [".qs-l", ".qs-tab", ".qs-l small", ".eb-fig dd", ".eb-fig dd.s"]) {
    const own = new RegExp("\\n\\.app " + sel.replace(/\./g, "\\.") + " \\{([^}]*)\\}").exec(frame);
    assert.ok(own, sel); assert.doesNotMatch(own[1], /ellipsis|overflow: hidden/, sel);
  }
  // on a phone every step keeps a name, a shorter one, and the full one stays for a screen reader
  assert.match(frame, /\.app \.qs-long \{ position: absolute;[^}]*clip: rect/);
  assert.match(frame, /\.app \.qs-short \{ display: block;/);
  // two fields that stack on a phone keep the space under the second one
  assert.match(BUILDER, /\.app \.qs-2:not\(:last-child\) > \.field:last-child \{ margin-bottom: 15px; \}/);
});

test("the job's site record: its save button stays at the end of the card, not over the card's words", () => {
  const foot = /\.app \.site-foot\{([^}]*)\}/.exec(read("app/(app)/projects/[id]/SiteRecord.jsx"))[1];
  assert.doesNotMatch(foot, /sticky|fixed|absolute/);
});

test("the wide tables turn into blocks by the room their card has, and each block names the figures its head named", () => {
  // the menu leaves a tablet's card about as wide as a phone, so the screen's own width says nothing
  const T = [
    ["app/(app)/jobs/jobs.css", /container:cs \/ inline-size/, /@container cs \(max-width:800px\)/, "app/(app)/jobs/CashView.jsx", 1],
    ["app/(app)/portfolios/portfolio.css", /container: dd \/ inline-size/, /@container dd \(max-width: 820px\)/, "app/(app)/portfolios/deadlines/page.jsx", 2],
    ["app/(app)/studio/payments/page.jsx", /container:pmt \/ inline-size/, /@container pmt \(max-width:640px\)/, "app/(app)/studio/payments/page.jsx", 2],
  ];
  for (const [css, box, rule, page, labels] of T) {
    const c = read(css);
    assert.match(c, box, css); assert.match(c, rule, css);
    assert.ok((read(page).match(/data-l=\{/g) || []).length >= labels, page);
  }
  // an empty cell takes no line, even on a late row (its own rule would show the label with nothing after it)
  assert.match(read("app/(app)/portfolios/portfolio.css"), /\.app \.dd-scroll \.dd-t td:empty \{ display: none; \}/);
});

test("the Atelier's five stages are never cut at the card's edge", () => {
  const hub = read("app/(app)/studio/hub.css");
  assert.match(hub, /\.app \.sx-flow \{ container: sxf \/ inline-size; \}/);
  assert.match(hub, /@container sxf \(max-width: 780px\)/);
  assert.doesNotMatch(hub, /\.sx-flow-line \{[^}]*overflow-x/);
  // the job's own stage line: on a phone the current stage keeps its name, and all five stay in the page for screen readers
  const kit = read("app/(app)/studio/studio-kit.jsx");
  assert.match(kit, /\.jb-step:not\(\.current\) \.jb-step-lbl\{position:absolute;width:1px;height:1px/);
});

test("the client's offer: a long quantity wraps in its own column and many months take one letter on a phone", () => {
  const css = read("app/p/[code]/proposal.css");
  assert.match(css, /\.po-eq li \{ grid-template-columns: 56px minmax\(0, 1fr\) minmax\(90px, auto\) minmax\(56px, 104px\)/);
  assert.match(css, /\.pp-bars-fig \{ container: ppb \/ inline-size;/);
  assert.match(read("app/p/[code]/ProdBars.jsx"), /month\(r\.month, "narrow"\)/);
});

test("the plus that adds a lead on a phone still has its words for screen readers", () => {
  assert.match(read("app/(app)/leads/AddLead.jsx"), /<span className="ld-add-tx">\{t\("lead_add", lang\)\}<\/span>/);
  const rule = /\.app \.cts-tools \.ld-add-tx \{([^}]*)\}/.exec(read("app/(app)/leads/addLead.css"))[1];
  assert.doesNotMatch(rule, /display: none|visibility/);
});

test("every colour and size a Studio style asks for is defined somewhere", () => {
  // an undefined variable silently drops the whole declaration: Monitoring's promised bars were invisible, a name was black on dark
  const seen = [...files("app", /\.(css|jsx?|mjs)$/), ...files("components", /\.(css|jsx?)$/), ...files("lib", /\.m?js$/)].map((f) => [f, readFileSync(f, "utf8")]);
  const defined = new Set();
  for (const [, c] of seen) {
    for (const m of c.matchAll(/(?<![\w-])["'`]?(--[a-zA-Z][\w-]*)["'`]?\s*:/g)) defined.add(m[1]);
    for (const m of c.matchAll(/setProperty\(\s*["'`](--[\w-]+)/g)) defined.add(m[1]);
    for (const m of c.matchAll(/@property\s+(--[\w-]+)/g)) defined.add(m[1]);
  }
  const missing = [];
  for (const [f, c] of seen) {
    if (!/[\\/](\(app\)|components|p|estimate|pay|d|s|offer-preview|widget)[\\/]/.test(f)) continue;
    for (const m of c.matchAll(/var\((--[a-zA-Z][\w-]*)\s*\)/g)) if (!defined.has(m[1])) missing.push(m[1] + " in " + f.slice(ROOT.length));
  }
  assert.deepEqual([...new Set(missing)], []);
  // the light and the dark theme each have their own rule colour
  assert.equal((THEME.match(/--hair:#/g) || []).length, 2);
});

test("windows drawn at the app's root find the workspace's own colours and type", () => {
  // a portal stands outside .dx, so what .dx alone defined was missing there (dark words on green in the lead form)
  const root = /\n\.app \{([^}]*)\}/.exec(read("app/(app)/dx.css"))[1];
  for (const v of ["--dx-d:", "--dx-on-green:"]) assert.ok(root.includes(v), v + " on .app");
  for (const f of ["components/ReceivedDialog.jsx", "app/(app)/catalog/CompareModal.jsx", "app/(app)/catalog/ProductDetailModal.jsx", "app/(app)/catalog/MyProductDetailModal.jsx"]) {
    assert.match(read(f), /<AppPortal>/, f + " opens over the whole screen, not inside the card that was pressed");
  }
});

test("a page's entrance never becomes the frame of a window, and a map keeps its layers to itself", () => {
  // "both" keeps the transform after the animation ends, and a transformed box frames every fixed window inside it
  for (const f of ["app/(app)/dx.css", "app/(app)/settings/settings.css"]) {
    const uses = read(f).match(/animation: dx-in [^;]*;/g) || [];
    assert.ok(uses.length, f);
    for (const u of uses) { assert.match(u, /\bbackwards;$/, f + ": " + u); }
  }
  assert.match(THEME, /\.leaflet-container\{isolation:isolate\}/);
});

test("rows that scroll sideways: loaded on every page, written out in full, and holding their hidden words", () => {
  const rows = read("app/(app)/rows.css");
  assert.match(read("app/(app)/layout.jsx"), /import "\.\/rows\.css";/);
  assert.match(rows, /\.dx-tabs, \.st-nav-row, \.pv-tabs\) \{ position: relative; \}/);
  // the build folds "animation:" and "animation-timeline:" into one line browsers do not read
  assert.doesNotMatch(rows.replace(/\/\*[\s\S]*?\*\//g, ""), /[^-]animation:/);
  assert.match(rows, /animation-name: dx-strip;[^}]*animation-timeline: scroll\(self inline\)/);
  // the header's own tabs keep level with the button beside them; the week keeps its crews in sight
  assert.match(read("app/(app)/dx.css"), /\.app \.dx-head-tools > \.dx-tabs \{ margin-bottom: 0; \}/);
  assert.match(read("app/(app)/jobs/jobs.css"), /th\[scope=row\],\.app \.jb-grid thead th:first-child\{position:sticky;left:0/);
});

test("on a phone nothing at the bottom hides under the app's own bar", () => {
  const nav = /calc\(var\(--mnav-h(,\s*66px)?\) \+ env\(safe-area-inset-bottom/;
  for (const [f, re] of [
    ["app/(app)/AppTheme.jsx", /\.toast\{bottom:([^}]*)\}/],
    ["app/(app)/catalog/CatalogManager.jsx", /\n {2}\.supbrowser-cmpbar\{bottom:([^}]*)\}/],
    ["app/(app)/settings/settings.css", /\n {2}\.app \.st-savebar \{ bottom: ([^}]*)\}/],
    ["app/(app)/studio/studio-kit.jsx", /@media\(max-width:768px\)\{\.pv-toast\{bottom:([^}]*)\}/],
  ]) {
    const m = re.exec(read(f)); assert.ok(m, f); assert.match(m[1], nav, f);
  }
  // the offer editor's foot takes the place of that bar (z 60): it stands over it, under any window (z 100), and keeps the phone's own margin
  const foot = /\n {2}\.app \.eb-foot \{([^}]*)\}/.exec(read("app/(app)/projects/[id]/editor.css"))[1];
  assert.match(foot, /position: fixed; z-index: 62;/);
  assert.match(foot, /env\(safe-area-inset-bottom/);
});

test("the demo note is a line at the top of the page, never over it", () => {
  const rule = /\n {2}\.demo-chip\{([^}]*)\}/.exec(THEME)[1];
  assert.doesNotMatch(rule, /position:(fixed|absolute|sticky)/);
  assert.match(rule, /max-width:1120px/, "the page's own edges");
});

test("a grid that holds a sideways table states its column, so the table scrolls and the page does not stretch", () => {
  assert.match(BUILDER, /\.app \.qs-cards \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(BUILDER, /\.app \.qs-after \{ display: grid; grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(read("components/DesignSuggestions.jsx"), /@container ds \(max-width:700px\)/);
  // the client's three scenarios stand under each figure's name on a phone, so the last one is never cut off
  assert.match(read("app/p/[code]/proposal.css"), /\.po-scen tr \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
});

test("switches, ticks and menus are drawn where they are used", () => {
  const view = read("app/(app)/jobs/JobsView.jsx");
  for (const l of view.match(/<label className="check">[\s\S]*?<\/label>/g) || []) assert.match(l, /className="toggle-pill"/, l.slice(0, 90));
  assert.match(THEME, /\.app\{[^}]*accent-color:var\(--green\)/);
  for (const f of [...files("app/(app)", /\.(css|jsx)$/), ...files("components", /\.(css|jsx)$/)]) assert.doesNotMatch(readFileSync(f, "utf8"), /accent-color:\s*var\(--amber/, f);
  const cmp = read("app/(app)/catalog/CompareModal.jsx");
  assert.match(cmp, /<style dangerouslySetInnerHTML/, "the comparison carries its own styles");
  assert.doesNotMatch(cmp, /className="ds-/, "not another component's");
  assert.match(read("app/(app)/studio/jobs/[id]/configure/SignaturePad.jsx"), /import "\.\/signature\.css";/);
  assert.match(read("components/moreMenu.css"), /\.app \.mm-list\.left \{ right: auto; left: 0; \}/);
  assert.match(read("components/commandPalette.css"), /@media[^{]*\{[\s\S]*?\.app \.dx-pal-x \{ display: grid; \}/, "a phone has no Esc key");
});

test("cards that stand side by side keep their lines level", () => {
  const mon = read("app/(app)/studio/monitoring/page.jsx"), hub = read("app/(app)/studio/hub.css");
  assert.match(mon, /\.mn-card\{[^}]*grid-template-rows:subgrid;grid-row:span 5/);
  assert.match(hub, /\.app \.sx-job \{\s*display: grid;[^}]*grid-template-rows: subgrid; grid-row: span 5/);
  // five lines a card, no more: a sixth would fall on the next card's first
  const card = read("app/(app)/studio/page.jsx").match(/className=\{"sx-job c-"[\s\S]*?<\/Link>/)[0];
  assert.equal((card.match(/\n {20}<(div|ol|p) /g) || []).length, 5);
  // six figures in rows of 6, 3 or 2, never five and one
  assert.match(mon, /\.pv-metrics\.mn-kpis\{grid-template-columns:repeat\(6,/);
  assert.match(mon, /@media\(max-width:1199px\)\{\.pv-metrics\.mn-kpis\{grid-template-columns:repeat\(3,/);
});

test("the workspace's equipment lists show the price on a phone without scrolling sideways", () => {
  const css = read("app/(app)/studio/jobs/[id]/configure/workspace.css"), step = read("app/(app)/studio/jobs/[id]/configure/EquipmentStep.jsx");
  const phone = css.slice(css.indexOf("@media (max-width: 720px)"));
  assert.match(phone, /\.app \.ws-tbl \.mid \{ display: none; \}/);
  assert.match(phone, /\.app \.ws-tbl td\.name small \{ display: block; \}/);
  assert.match(step, /columns\.slice\(1, -1\)/, "what the hidden columns say stands under the name");
  // two choices share the row while their words fit, and take a line each when they do not
  assert.match(css, /\.app \.ws-seg\.full button \{ flex: 1 1 0; min-width: max-content; \}/);
  // a month's note at the edge of the card opens inwards
  assert.match(css, /\.app \.ws-bar:nth-last-child\(-n \+ 4\) \.ws-bar-tip \{ left: auto; right: 0;/);
});
