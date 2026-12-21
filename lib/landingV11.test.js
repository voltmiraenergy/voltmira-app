// lib/landingV11.test.js: what is new in homepage v11 (the sun). The claims on the page are tied to the data they come from, so neither can drift from the other:
// the headline figures (15 % over Berlin, 3.5 times in June, 4.4 times in two years) are checked against the baked PVGIS table and the market sources. The photographs
// are checked as a set: every file exists, the two layers of the hero line up, every picture is credited. The script's contract with the markup is checked too.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { renderLanding, LANGS, OFFERED, dictFor, DEFAULT_DESIGN } from "./landing.js";
import { I18N_V11 } from "../app/_landing/i18n-v11.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8").replace(/\r\n?/g, "\n");
const html = read("app/_landing/landing-v11.html");
const sunJs = read("public/landing/v11/sun.js");
const pageJs = read("public/landing/v11/landing.js");
const css = read("public/landing/v11/landing-v11.css");
const DATA = JSON.parse(read("app/_landing/sun-data-v11.json"));
const require = createRequire(import.meta.url);

test("v11 is still on disk and renders by name; the served design is one constant to change", () => {
  assert.ok(["v12", "v13", "v14", "v15", "v16", "v17", "v19"].includes(DEFAULT_DESIGN));
  assert.notEqual(renderLanding("ro"), renderLanding("ro", "v11"));
});

test("the baked PVGIS table is inlined in every language as an inert JSON block that parses, with no markup in it", () => {
  for (const lang of OFFERED) {
    const page = renderLanding(lang, "v11");
    const m = /<script type="application\/json" id="sunData">([\s\S]*?)<\/script>/.exec(page);
    assert.ok(m, `${lang}: the block is there`);
    assert.ok(!m[1].includes("<"), `${lang}: nothing in it can close the block`);
    const d = JSON.parse(m[1]);
    assert.equal(d.meanW.length, 12);
    assert.equal(d.year, 1214);
    assert.ok(!page.includes("__SUNDATA__"), `${lang}: no placeholder is left`);
  }
});

test("the dictionary of v11 has the same keys in Romanian, Russian and Ukrainian, and every key it adds is used by the page", () => {
  const ro = Object.keys(I18N_V11.ro).sort();
  assert.deepEqual(Object.keys(I18N_V11.ru).sort(), ro);
  assert.deepEqual(Object.keys(I18N_V11.uk).sort(), ro);
  const used = new Set([...html.matchAll(/\sdata-i18n(?:-ph|-alt|-aria)?="([^"]+)"/g)].map((m) => m[1]));
  const unused = ro.filter((k) => !used.has(k));
  assert.deepEqual(unused, [], "keys no element uses");
  for (const lang of ["ro", "ru", "uk"]) assert.deepEqual([...used].filter((k) => !dictFor(lang, "v11")[k]), [], `${lang}: keys the page uses that have no line`);
});

test("the headline figures are true of the data: Chișinău 15 % over Berlin, June about 3.5 times December, December under a third of June, 4.4 times in two years", () => {
  const e = Object.fromEntries(DATA.cities.map((c) => [c.id, c.e]));
  const over = Math.round((e.chi / e.ber - 1) * 100);
  assert.equal(over, 15);
  assert.match(html, /A panel in Chișinău makes 15% more than the same panel in Berlin/);
  assert.match(I18N_V11.ro.v11_eu_h, /cu 15% mai mult/); assert.match(I18N_V11.ru.v11_eu_h, /на 15% больше/); assert.match(I18N_V11.uk.v11_eu_h, /на 15% більше/);
  const ratio = DATA.monthly[5] / DATA.monthly[11];
  assert.ok(ratio >= 3.4 && ratio <= 3.7, `June to December is ${ratio.toFixed(2)}`);
  assert.match(html, /about 3\.5 times/);
  assert.ok(DATA.monthly[11] / DATA.monthly[5] < 1 / 3);
  assert.match(html, /less than a third of June/);
  // the market: 162 MW at the end of 2023 and 710 MW at the end of 2025 (CNED, through pv magazine) is 4.4 times
  assert.equal((710 / 162).toFixed(1), "4.4");
  assert.match(html, /grew 4\.4 times in two years/);
  for (const n of ["162", "710", "315.7", "8713"]) assert.ok(html.includes(`data-n="${n}"`), `market figure ${n}`);
  for (const lang of ["ro", "ru", "uk"]) assert.match(I18N_V11[lang].v11_mo_h, /4,4/);
});

test("the Europe bars are the data, in order, with the three Moldovan towns marked and a right-hand figure for each", () => {
  const rows = [...html.matchAll(/<li class="eu-row( md)?" style="--v:(\d+)"><span class="eu-n" data-i18n="v11_c_([a-z]+)">/g)].map((m) => ({ md: !!m[1], v: +m[2], id: m[3] }));
  assert.equal(rows.length, DATA.cities.length);
  rows.forEach((r, i) => { assert.equal(r.id, DATA.cities[i].id); assert.equal(r.v, DATA.cities[i].e); assert.equal(r.md, DATA.cities[i].md); });
  assert.ok(rows.every((r, i) => i === 0 || r.v >= rows[i - 1].v), "ascending");
  for (const lang of ["ro", "ru", "uk"]) for (const c of DATA.cities) assert.ok(I18N_V11[lang]["v11_c_" + c.id], `${lang} ${c.id}`);
});

test("the market figures link to their sources, which open safely and tell the destination nothing", () => {
  const links = [...html.matchAll(/<a href="(https:\/\/www\.pv-magazine\.com\/[^"]+)"([^>]*)>/g)];
  assert.equal(links.length, 2);
  for (const [, , attrs] of links) { assert.match(attrs, /rel="noopener noreferrer"/); assert.match(attrs, /referrerpolicy="no-referrer"/); }
});

test("every photograph is a set of files that exist, the two layers of the hero line up exactly, and every picture is credited", async () => {
  const sharp = require("sharp");
  const refs = [...new Set([...html.matchAll(/\/landing\/v11\/photo\/([a-z0-9-]+\.(?:avif|webp))/g)].map((m) => m[1]))];
  assert.ok(refs.length >= 20, "a real set of files");
  for (const f of refs) assert.ok(fs.existsSync(path.join(ROOT, "public/landing/v11/photo", f)), f);
  // the sky and the treeline cut-out must be the very same size at every width, or the sun would not set behind the trees
  for (const w of [1000, 1600, 2400, 3200]) {
    const a = await sharp(path.join(ROOT, `public/landing/v11/photo/dawn-${w}.webp`)).metadata(), b = await sharp(path.join(ROOT, `public/landing/v11/photo/dawn-fg-${w}.webp`)).metadata();
    assert.equal(a.width, b.width); assert.equal(a.height, b.height); assert.ok(b.hasAlpha, "the cut-out has transparency");
  }
  const dims = await sharp(path.join(ROOT, "public/landing/v11/photo/dawn-1600.webp")).metadata();
  assert.match(sunJs, new RegExp(`const IW = ${dims.width}, IH = ${dims.height};`), "the script's proportions are the photograph's");
  // weight: the first-screen image stays light
  assert.ok(fs.statSync(path.join(ROOT, "public/landing/v11/photo/dawn-1600.avif")).size < 120 * 1024);
  assert.ok(fs.statSync(path.join(ROOT, "public/landing/v11/photo/dawn-2400.avif")).size < 200 * 1024);
  // every picture has both formats, real dimensions (no layout shift) and, where it carries meaning, words
  for (const pic of html.matchAll(/<picture[^>]*>[\s\S]*?<\/picture>/g)) {
    assert.match(pic[0], /type="image\/avif"/); assert.match(pic[0], /type="image\/webp"/);
    assert.match(pic[0], /<img[^>]*\swidth="\d+"[^>]*\sheight="\d+"|<img[^>]*\sheight="\d+"[^>]*\swidth="\d+"/, "width and height");
    assert.match(pic[0], /\salt="/, "an alt attribute (empty for decoration)");
  }
  // credit: the photographer, the licence and the file's own page, for each of the four photographs shown
  for (const [author, page] of [["Alexandru Damashkan", "Pragurile_nistrului"], ["Diego Delso", "Monasterio_Orheiul_Vechi"], ["Bogachuk Anya", "Lacul_Comsomolistilor"], ["Evghenii Pitica", "Sunset_Moldova"]]) {
    assert.ok(new RegExp(`<a href="https://commons\\.wikimedia\\.org/wiki/File:${page}[^"]*"[^>]*>${author}</a>, CC BY-SA 4\\.0`).test(html), `${author} is credited on the page`);
  }
  const credits = read("app/(legal)/credits/page.jsx");
  for (const name of ["Alexandru Damashkan", "Bogachuk Anya", "Evghenii Pitica", "Diego Delso"]) assert.ok(credits.includes(name), `${name} is on the credits page`);
  assert.match(credits, /CC BY-SA 4\.0/);
});

test("the script and the markup agree: every id the sun script reads exists, every string it reads exists in every language, and the page announces estimates to it", () => {
  const ids = [...new Set([...sunJs.matchAll(/\$\("#([A-Za-z0-9_]+)"/g)].map((m) => m[1]))];
  const missing = ids.filter((id) => !new RegExp(`id="${id}"`).test(html));
  assert.deepEqual(missing, [], "ids the script reads that the page does not have");
  const keys = [...new Set([...html.matchAll(/data-s="([a-z_]+)"/g)].map((m) => m[1]))];
  for (const k of ["rd_high", "rd_below", "rd_edge", "night", "place_chi", "place_yours", "today", "high", "bearing", "kw", "kwh", "h", "e", "s", "w", "yours", "note"]) assert.ok(keys.includes(k), `string ${k} is in the page`);
  // and the other way round: every string the script reads by name (S.name, or a key handed to heightWords) is one the page carries
  const read = new Set([...sunJs.matchAll(/\bS\.([a-z_]+)/g)].map((m) => m[1]).concat([...sunJs.matchAll(/heightWords\([^,)]+,\s*"([a-z_]+)"\)/g)].map((m) => m[1])));
  const unknown = [...read].filter((k) => !keys.includes(k));
  assert.deepEqual(unknown, [], "strings the script reads that the page does not carry");
  assert.match(pageJs, /new CustomEvent\("vm:estimate", \{ detail: b \}\)/);
  assert.match(sunJs, /document\.addEventListener\("vm:estimate"/);
  // the foreground's ridge profile is 96 columns of plausible fractions
  const ridge = /const RIDGE = \[([^\]]+)\]/.exec(sunJs)[1].split(",").map(Number);
  assert.equal(ridge.length, 96);
  assert.ok(ridge.every((x) => x > 0.4 && x < 0.62));
});

test("the sun script has no outside host, no storage, no personal data, and respects reduced motion", () => {
  assert.ok(!/https?:\/\//.test(sunJs.replace(/\/\/.*$/gm, "")), "no URL in the script's code");
  assert.ok(!/localStorage|sessionStorage|document\.cookie|navigator\.sendBeacon/.test(sunJs));
  assert.match(sunJs, /prefers-reduced-motion: reduce/);
  // every reduced-motion block of the stylesheet, with its nested braces: the bars, the photograph's fade and the hint do not animate
  const blocks = [];
  for (const m of css.matchAll(/@media \(prefers-reduced-motion:reduce\)\{/g)) {
    let depth = 1, i = m.index + m[0].length;
    while (i < css.length && depth) { const c = css[i++]; if (c === "{") depth++; else if (c === "}") depth--; }
    blocks.push(css.slice(m.index, i));
  }
  assert.ok(blocks.some((b) => /\.eu-b i\{[^}]*transition:none/.test(b)), "the Europe bars do not animate under reduced motion");
  assert.ok(blocks.some((b) => /\.stage-bg\{[^}]*transition:none/.test(b)), "the photograph does not fade in under reduced motion");
  assert.ok(blocks.some((b) => /\.stage-hint\{[^}]*transition:none/.test(b)), "the hint does not animate under reduced motion");
});

test("the first screen is built for a phone: the estimate button is what must be seen, and the stage's height cannot feed back on itself", () => {
  // the stage's required height comes from the content and the window only, never from its own height (that loop froze a 320 px screen once)
  const fit = /function fit\(\) \{([\s\S]*?)\n  \}\n/.exec(sunJs)[1];
  assert.ok(!/stageEl\.clientHeight\s*;?\s*$/m.test(fit.split("setProperty(\"--need\"")[0]), "the need is computed before the stage's own height is read");
  assert.match(fit, /setProperty\("--need"/);
  assert.match(css, /min-height:max\(100svh,660px,var\(--need,0px\)\)/);
  assert.match(css, /\.stage-copy\{display:contents\}/);
});

test("the design rules hold in every file and every string of v11: no em dash, check mark, bullet or status dot, and a middle dot only inside the unit кВт·ч or кВт·год", () => {
  const texts = { "landing-v11.html": html, "sun.js": sunJs, "landing.js": pageJs, "landing-v11.css": css };
  for (const lang of Object.keys(I18N_V11)) for (const [k, v] of Object.entries(I18N_V11[lang])) texts[`${lang}:${k}`] = v;
  const forbidden = { "em dash": "—", "check mark": "✓", "heavy check mark": "✔", "bullet": "•", "black circle": "●", "white circle": "○", "middle dot": "·" };
  const found = [];
  for (const [where, text] of Object.entries(texts)) {
    const s = String(text).replace(/кВт·(?:ч|год)/g, "");
    for (const [name, ch] of Object.entries(forbidden)) if (s.includes(ch)) found.push(`${where}: ${name}`);
  }
  assert.deepEqual(found, []);
});
