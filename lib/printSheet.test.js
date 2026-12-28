// The proposal PDF (app/p/[code]/PrintSheet.jsx, printed by lib/renderProposalPdf.js). The route waits for one element of
// the sheet before printing; if the sheet is restyled and that class goes, every PDF fails after a 20 s wait and the
// installer is sent to the print view instead. And the running header carries typed names inside a <style>.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const sheet = fs.readFileSync(new URL("../app/p/[code]/PrintSheet.jsx", import.meta.url), "utf8");
const route = fs.readFileSync(new URL("./renderProposalPdf.js", import.meta.url), "utf8");

test("both PDF routes wait for an element the print sheet draws", () => {
  const preview = fs.readFileSync(new URL("../app/api/projects/[id]/offer-preview-pdf/route.js", import.meta.url), "utf8");
  for (const [name, src] of [["renderProposalPdf", route], ["offer-preview-pdf", preview]]) {
    const m = /renderPdf\([\s\S]*?ready:\s*"\.([\w-]+)"/.exec(src);
    assert.ok(m, `${name} passes a ready selector`);
    assert.ok(new RegExp(`className="[^"]*\\b${m[1]}\\b`).test(sheet), `${name}: .${m[1]} is in PrintSheet.jsx`);
  }
});

test("the page numbers and the running header live in the @page margin boxes", () => {
  assert.match(sheet, /@bottom-right\{content:\$\{pageContent\}/);
  assert.match(sheet, /counter\(pages\)/);
  assert.match(sheet, /@page :first\{ @top-left\{content:none\}/);
});

test("names in the running header cannot close the <style>", () => {
  const m = /const cssText = \(s\) => (.+);\n/.exec(sheet);
  assert.ok(m, "cssText is defined");
  const cssText = new Function("s", "return " + m[1] + ";");
  const out = cssText('Solar "Nord" </style><script>x</script>\\');
  assert.ok(!out.includes("</style"), out);
  assert.ok(!/[^\\]"[^"]*"/.test(out.slice(1, -1)), "inner quotes are escaped: " + out);
});

test("the print sheet's fonts are ones the PDF embeds as real text, and every figure is in one family", async () => {
  // Inter: static cuts injected by the PDF route (lib/interEmbed.js). Inter Tight: static Medium (500) and Bold (700) cuts,
  // inlined by the sheet itself (lib/monoEmbed.js, made by scripts/build-mono-embed.mjs), never fetched. A variable
  // font would print as Type3 bitmaps.
  const { HEAD_EMBED_CSS } = await import("./monoEmbed.js");
  const faces = HEAD_EMBED_CSS.match(/@font-face\{[^}]*\}/g) || [];
  assert.equal(faces.length, 6, "latin, Romanian and Cyrillic, in two weights");
  for (const f of faces) {
    assert.match(f, /font-family:'Inter Tight'/);
    assert.match(f, /font-weight:(500|700);/, "one static weight per face, not a range");
    assert.match(f, /src:url\(data:font\/woff2;base64,/);
  }
  assert.deepEqual([...new Set(faces.map((f) => /font-weight:(\d+)/.exec(f)[1]))].sort(), ["500", "700"]);
  assert.match(sheet, /import \{ HEAD_EMBED_CSS \} from "\.\.\/\.\.\/\.\.\/lib\/monoEmbed\.js"/);
  assert.ok(!/fonts\.googleapis/.test(sheet));
  // one font for the numbers (the user, 2026-12-05): no monospace anywhere in the offer, on paper or on the web
  assert.ok(!/JetBrains|monospace/.test(sheet), "no monospace in the PDF");
  assert.match(sheet, /const M = D;/);
  assert.match(sheet, /\.m,\.print-sheet \.m\{font-family:\$\{M\};font-weight:500;/);
  // a figure among the headline figures looks exactly like its neighbours
  assert.match(sheet, /\.q-kpi b\{[^}]*font-family:\$\{D\};font-weight:700;font-size:14px/);
  assert.match(sheet, /\.q-kpi b\.m\{font-family:\$\{D\};font-weight:700;font-size:14px\}/);
  const web = fs.readFileSync(new URL("../app/p/[code]/proposal.css", import.meta.url), "utf8");
  assert.ok(!/VM Offer Mono|JetBrains|monospace/.test(web.slice(web.indexOf(".pp.po {"))), "no monospace in the web offer");
  assert.ok(!/\.po-kpi dd\.po-m/.test(web), "the web offer's headline figures all look alike");
});

test("nothing on the sheet is wider than its place: Chrome shrinks the whole document for one line that sticks out", () => {
  // "1 set, pentru 13 panouri" in the last column of the equipment did, on every offer with the starter equipment (December 2026)
  const qty = /\.q-eq \.qty\{([^}]*)\}/.exec(sheet)[1];
  assert.doesNotMatch(qty, /nowrap/);
  // the key figures: three to a row, so "100.650 kWh" and "nu în 25 de ani" have room and no name wraps
  assert.match(sheet, /\.q-kpi\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(sheet, /\.q-kpi > div:nth-child\(3n\+1\)\{padding-left:0;border-left:0\}/);
  // the reader's own decimal mark for the day and night tariffs
  assert.match(sheet, /as_md_tariff_v", \{ d: nf\(E\.mdDayRateMdl, 2\)/);
});

test("the offer prints as a whole-page cover and four sheets: the offer, the system, the money, the terms and acceptance", () => {
  const pages = sheet.match(/className=\{?"p-page[^"]*"/g) || [];
  assert.equal(pages.length, 5, pages.join(", "));
  assert.match(pages[0], /p-cover/);
  assert.match(pages[4], /p-last/);
  // the cover has no running header, footer or page number; the next pages count it ("Page 2 of 5")
  assert.match(sheet, /@page :first\{ @top-left\{content:none\} @top-right\{content:none\} @bottom-left\{content:none\} @bottom-right\{content:none\} \}/);
  // no price on the cover: the money starts on the offer page
  const cover = sheet.slice(sheet.indexOf('className="p-page p-cover"'), sheet.indexOf("================= page 2: the commercial offer"));
  assert.ok(cover.length > 500 && !/q\.cost|q4_total/.test(cover), "the cover carries no price");
  // the acceptance text does not count pages
  const text = fs.readFileSync(new URL("../app/p/[code]/text.js", import.meta.url), "utf8");
  assert.ok(!/four pages|patru pagini|четыр[её]х страницах|чотирьох сторінках/.test(text), "no page count in the texts");
  // financing appears only when the installer entered a loan
  assert.match(sheet, /\{loan > 0 && \(/);
});

test("a note that names a page by number names the page that really holds it", () => {
  const blocks = sheet.split(/<div className=\{?"p-page/).slice(1);
  const pageOf = (needle) => blocks.findIndex((b) => b.includes(needle)) + 1;
  const text = fs.readFileSync(new URL("../app/p/[code]/text.js", import.meta.url), "utf8");
  const en = (k) => new RegExp(`${k}: \\{ en: "([^"]*)"`).exec(text)[1];
  const money = pageOf('p("q4_p3_h")'), warranties = pageOf('className="q-t q-war"');
  assert.deepEqual([money, warranties], [4, 5]);
  assert.match(en("q4_est_note"), new RegExp(`page ${money}\\b`), "the scenarios");
  assert.match(en("q4_eq_war"), new RegExp(`page ${warranties}\\b`), "the warranty table");
});

test("no white tile behind an equipment photo or the price, on paper or on the web (the user, 2026-12-06)", () => {
  const rule = (src, sel) => (new RegExp(`\\${sel}\\s*\\{([^}]*)\\}`).exec(src) || [])[1] || "";
  for (const sel of [".q-img", ".q-price", ".q-signed"]) assert.ok(!/#fff\b|#ffffff\b|white/i.test(rule(sheet, sel)), `${sel} in the PDF`);
  assert.match(rule(sheet, ".q-img img"), /mix-blend-mode:multiply/);
  const web = fs.readFileSync(new URL("../app/p/[code]/proposal.css", import.meta.url), "utf8");
  assert.ok(!/background/.test(rule(web, ".po-img")), ".po-img on the web has no tile");
  assert.match(rule(web, ".po-img img"), /mix-blend-mode: multiply/);
});

test("the PDF is printed on white paper, not cream (the user, 2026-12-20)", () => {
  assert.match(sheet, /const PAGE = "#FFFFFF"/);
  assert.match(sheet, /@page\{ size:A4; margin:[^;]+; background:\$\{PAGE\};/);
  assert.match(sheet, /html,body\{background:\$\{PAGE\}!important/);
  assert.ok(!/CREAM|#F7F5EF|#FCFBF7|#EFEBE1/i.test(sheet), "no cream left in the sheet");
  const view = fs.readFileSync(new URL("../app/p/[code]/OfferView.jsx", import.meta.url), "utf8");
  const print = /if \(printMode\) \{[\s\S]*?<main lang=\{lang\} style=\{\{ background: "([^"]+)"/.exec(view);
  assert.ok(print, "the print view wraps the sheet in a <main>");
  assert.equal(print[1], "#FFFFFF", "the print view's own ground is white too");
});

test("every new proposal text exists in Romanian, Russian and English, with none of the banned marks", async () => {
  const src = fs.readFileSync(new URL("../app/p/[code]/text.js", import.meta.url), "utf8");
  const keys = [...src.matchAll(/^\s+(q4_\w+): \{(.*)\},?$/gm)];
  assert.ok(keys.length > 80, "q4 keys found: " + keys.length);
  for (const [, k, body] of keys) {
    for (const l of ["en", "ro", "ru"]) assert.match(body, new RegExp(`\\b${l}: "`), `${k} has ${l}`);
    assert.ok(!/[—·✓✔]/.test(body), `${k} has an em dash, middle dot or check mark`);
  }
  // every key the sheet asks for exists
  const used = new Set([...sheet.matchAll(/p\("(q4_\w+)"[,)]/g)].map((m) => m[1]));
  const have = new Set(keys.map((m) => m[1]));
  for (const k of used) assert.ok(have.has(k), "missing text " + k);
});

test("the web offer's styles never redeclare a face the PDF embeds", () => {
  // proposal.css loads with the print view too; the PDF printer blocks font files (lib/renderProposalPdf.js), so a
  // fetched copy of a family the sheet embeds makes the font load fail and the PDF with it (seen 2026-12-05)
  const css = fs.readFileSync(new URL("../app/p/[code]/proposal.css", import.meta.url), "utf8");
  const families = [...css.matchAll(/@font-face\s*\{[^}]*font-family:\s*'([^']+)'/g)].map((m) => m[1]);
  for (const f of families) assert.ok(!["JetBrains Mono", "Inter Tight", "Inter"].includes(f), `proposal.css declares ${f}`);
});

// "Your house with panels" (2026-12-20): with no photo of their own, an offer whose roof was drawn opens on the client's own roof from
// above with the panels it sells. Only offers made from that day carry the mark, so an offer already sent keeps its picture.
test("the cover is the client's roof with its panels, on new offers only, and the picture is never shown twice", () => {
  const snap = fs.readFileSync(new URL("./proposalSnapshot.js", import.meta.url), "utf8");
  assert.match(snap, /const drawn = roofDrawn\(\{ design: p\.site_design, bom: p\.bom, kw: p\.kw \}\);/, "the roof as it was drawn, with the panels of the offer's own list (lib/roofDrawn.js)");
  assert.match(snap, /quoted: Math\.max\(0, Number\(modules\) \|\| 0\),[\s\S]{0,260}cover: true,/, "new snapshots mark the roof view as the cover");
  const web = fs.readFileSync(new URL("../app/p/[code]/OfferView.jsx", import.meta.url), "utf8");
  for (const [name, src] of [["PrintSheet", sheet], ["OfferView", web]]) {
    assert.match(src, /const satCover = !roofPhoto && !!roofSat\?\.cover;/, `${name}: the installer's own photo still comes first`);
    assert.match(src, /: satCover\s*\? \{ el: <RoofSatellite roof=\{roofSat\}/, `${name}: the roof from above is the cover`);
    assert.match(src, /const above = roofSat && [^\n]*!satCover/, `${name}: not shown again further down`);
  }
});
