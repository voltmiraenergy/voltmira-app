// lib/seo.test.js: what search engines and link previews read on the public site (2026-12-06). Every page names the organisation and its founder in
// valid structured data, has its own link card on disk in its language, is in the sitemap with all its languages, and the About page says who made VoltMira.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { renderLanding } from "./landing.js";
import { renderSitePage, SITE_PAGE_NAMES, ogCard } from "./sitePages.js";
import { renderVerify, VERIFY_PATH } from "./toolPage.js";
import { SITE_PATHS, SITE_LANGS } from "./sitePaths.js";
import { pageGraph, graphScript, FOUNDER_NAME } from "./structuredData.js";
import sitemap from "../app/sitemap.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const SITE = "https://voltmira.com";
const pages = () => [
  ...SITE_LANGS.map((l) => ["home", l, renderLanding(l)]),
  ...SITE_LANGS.map((l) => ["verify", l, renderVerify(l)]),
  ...SITE_PAGE_NAMES.flatMap((n) => SITE_LANGS.map((l) => [n, l, renderSitePage(n, l)])),
];
const ldBlocks = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const graphOf = (html) => ldBlocks(html).find((b) => Array.isArray(b["@graph"]));

test("every public page carries one valid graph naming VoltMira and its founder, in the page's language", () => {
  for (const [name, lang, html] of pages()) {
    const blocks = ldBlocks(html);
    assert.equal(blocks.filter((b) => b["@graph"]).length, 1, `${name}:${lang}: one graph`);
    const g = graphOf(html)["@graph"];
    const org = g.find((n) => n["@type"] === "Organization");
    const person = g.find((n) => n["@type"] === "Person");
    assert.ok(org && person, `${name}:${lang}: organisation and person`);
    assert.equal(person.name, FOUNDER_NAME, `${name}:${lang}: founder's name`);
    assert.equal(FOUNDER_NAME, "Bogdan Toctarov");
    assert.deepEqual(org.founder, { "@id": person["@id"] }, `${name}:${lang}: the organisation points to its founder`);
    assert.equal(person.url, SITE + SITE_PATHS.about[lang], `${name}:${lang}: the founder's page is the About page in this language`);
    const page = g.find((n) => /Page$/.test(n["@type"]));
    assert.ok(page, `${name}:${lang}: the page itself`);
    assert.equal(page.inLanguage, lang, `${name}:${lang}: page language`);
    const url = name === "verify" ? SITE + VERIFY_PATH[lang] : SITE + SITE_PATHS[name][lang];
    assert.equal(page.url, url, `${name}:${lang}: page address`);
    // every @id that is pointed to is defined in the same graph
    const ids = new Set(g.map((n) => n["@id"]));
    const refs = JSON.stringify(g).match(/\{"@id":"[^"]+"\}/g) || [];
    for (const r of refs) assert.ok(ids.has(JSON.parse(r)["@id"]), `${name}:${lang}: ${r} is defined`);
    if (name !== "home") assert.ok(g.some((n) => n["@type"] === "BreadcrumbList"), `${name}:${lang}: breadcrumb`);
  }
});

test("the tools are described as free web applications, the About page as an about page, the methodology as an article by the founder", () => {
  for (const lang of SITE_LANGS) {
    for (const [name, html] of [["discover", renderSitePage("discover", lang)], ["verify", renderVerify(lang)]]) {
      const app = graphOf(html)["@graph"].find((n) => n["@type"] === "WebApplication");
      assert.ok(app, `${name}:${lang}: WebApplication`);
      assert.equal(app.isAccessibleForFree, true);
      assert.equal(app.offers.price, "0");
    }
    assert.ok(graphOf(renderSitePage("about", lang))["@graph"].some((n) => n["@type"] === "AboutPage"), `about:${lang}`);
    const art = graphOf(renderSitePage("methodology", lang))["@graph"].find((n) => n["@type"] === "Article");
    assert.ok(art && art.author && art.author["@id"].endsWith("#founder"), `methodology:${lang}: article by the founder`);
    assert.ok(graphOf(renderLanding(lang))["@graph"].some((n) => n["@type"] === "SoftwareApplication" && /Studio/.test(n.name)), `home:${lang}: VoltMira Studio`);
  }
});

test("the structured data cannot close its own script tag", () => {
  const s = graphScript("about", "ro", { title: "</script><script>alert(1)</script>", desc: "a b", heading: "x" });
  assert.equal((s.match(/<\/script>/g) || []).length, 1);
  assert.ok(!s.includes(" "));
  assert.ok(JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/g, "")));
  assert.ok(pageGraph("home", "ro")["@graph"].length > 0);
});

test("every page names its own link card, in its language, and the card is on disk at 1200 x 630", () => {
  for (const [name, lang, html] of pages()) {
    const m = /<meta property="og:image" content="https:\/\/voltmira\.com(\/[^"]+)">/.exec(html);
    assert.ok(m, `${name}:${lang}: og:image`);
    assert.equal(m[1], ogCard(name, lang), `${name}:${lang}: the card of this page and language`);
    const file = path.join(ROOT, "public", m[1]);
    assert.ok(fs.existsSync(file), `${name}:${lang}: ${m[1]} is on disk (run node scripts/og-v17.mjs)`);
    const b = fs.readFileSync(file);
    // a JPEG's frame header carries its size: find the SOF0/SOF2 marker
    let i = 2, w = 0, h = 0;
    while (i < b.length) {
      const marker = b[i + 1], len = b.readUInt16BE(i + 2);
      if (marker === 0xc0 || marker === 0xc2) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; }
      i += 2 + len;
    }
    assert.deepEqual([w, h], [1200, 630], `${name}:${lang}: 1200 x 630`);
    assert.match(html, /<meta property="og:image:alt" content="[^"]+">/, `${name}:${lang}: the card is described`);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, `${name}:${lang}: large card`);
  }
});

test("no public page asks to be kept out of search", () => {
  for (const [name, lang, html] of pages()) assert.ok(!/<meta name="robots" content="[^"]*noindex/.test(html), `${name}:${lang}`);
});

test("the About page says who made VoltMira, in every language, and the footer of every page links to it", () => {
  for (const lang of SITE_LANGS) {
    const html = renderSitePage("about", lang);
    assert.match(html, /<h1[^>]*>[^<]+<\/h1>/, `${lang}: headline`);
    assert.ok(html.includes("Bogdan Toctarov"), `${lang}: the founder is named on the page`);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE}${SITE_PATHS.about[lang]}">`), `${lang}: canonical`);
    assert.ok(!/__[A-Za-z_]+__|data-i18n="v12_ab_[a-z_0-9]+">\s*<\//.test(html), `${lang}: nothing left unfilled`);
    for (const [name, l, page] of pages()) if (l === lang) assert.ok(page.includes(`href="${SITE_PATHS.about[lang]}"`), `${name}:${lang}: links to About`);
  }
});

test("the sitemap lists every public page in every language, each with its full language set, and nothing that is kept out of search", () => {
  const entries = sitemap();
  const urls = entries.map((e) => e.url);
  assert.equal(new Set(urls).size, urls.length, "no address twice");
  for (const [name, paths] of Object.entries(SITE_PATHS)) {
    for (const lang of SITE_LANGS) {
      const e = entries.find((x) => x.url === SITE + paths[lang]);
      assert.ok(e, `${name}:${lang} listed`);
      for (const l of SITE_LANGS) assert.equal(e.alternates.languages[l], SITE + paths[l], `${name}:${lang}: alternate ${l}`);
      assert.equal(e.alternates.languages["x-default"], SITE + paths.ro, `${name}:${lang}: x-default is Romanian`);
      assert.match(e.lastModified, /^\d{4}-\d{2}-\d{2}$/);
    }
  }
  for (const u of urls) assert.ok(!/\/(uk|preview|demo|dashboard|studio|p|login|my)(\/|$)/.test(u.replace(SITE, "")), `${u} is not a search page`);
  assert.ok(!fs.existsSync(path.join(ROOT, "public", "sitemap.xml")), "no static sitemap shadows the generated one");
});
