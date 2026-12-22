// One product (2026-12-22): what the v20 homepage brought to the rest of VoltMira. Studio's two tools (Discover, Verify) share a Studio bar
// that says which tool you are in and puts the other one a tap away; every page with the site's header wears the homepage's look
// (public/landing/v20/app.css, loaded last); Discover says plainly what it does today and what is still to come; the link cards are new;
// My VoltMira uses the same type and colours, and its sign-in says "opens soon" where accounts are off. These tests keep that true.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderSitePage, SITE_PAGE_NAMES, ogCard } from "./sitePages.js";
import { renderVerify } from "./toolPage.js";
import { renderLanding } from "./landing.js";
import { SITE_LANGS, SITE_PATHS } from "./sitePaths.js";
import { I18N_APP } from "../app/_landing/i18n-app.mjs";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");
const OFF = { NODE_ENV: "test" };
const render = (name, lang) => (name === "verify" ? renderVerify(lang, OFF) : renderSitePage(name, lang, OFF));

/** The width and height a JPEG says it has (its first frame header), read without an image library. */
function jpegSize(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.readUInt16BE(0), 0xffd8, `${file} is a JPEG`);
  for (let i = 2; i < b.length; ) {
    const marker = b.readUInt16BE(i), len = b.readUInt16BE(i + 2);
    if (marker >= 0xffc0 && marker <= 0xffc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error(`${file}: no frame header`);
}

test("Discover and Verify, the homeowners' two tools, point to each other in plain words, with no tab bar (the user's wish, 2026-12-22)", () => {
  for (const lang of SITE_LANGS) {
    const disc = render("discover", lang), ver = render("verify", lang);
    for (const html of [disc, ver]) assert.doesNotMatch(html, /class="stb/, `${lang}: no Studio tab bar`);
    const have = (/<p class="dc-have">[\s\S]*?<\/p>/.exec(disc) || [])[0];
    assert.ok(have && have.includes(`href="${SITE_PATHS.verify[lang]}"`), `${lang} discover: the way to Verify`);
    const alt = (/<p class="vx-alt">[\s\S]*?<\/p>/.exec(ver) || [])[0];
    assert.ok(alt && alt.includes(`href="${SITE_PATHS.discover[lang]}"`), `${lang} verify: the way to Discover`);
    assert.doesNotMatch(alt, /__[A-Z_]+__/, "no placeholder left");
    if (lang !== "en") assert.doesNotMatch(alt, /No offer yet/, `${lang} verify: the line is translated`);
  }
});

test("every page with the site's header wears the homepage's look: app.css exists and is the last stylesheet", () => {
  assert.ok(fs.existsSync(ROOT + "public/landing/v20/app.css"));
  for (const lang of SITE_LANGS) {
    for (const name of [...SITE_PAGE_NAMES, "verify"]) {
      const html = render(name, lang);
      const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
      assert.match(sheets.at(-1), /^\/landing\/v20\/app\.css/, `${lang} ${name}: app.css comes last`);
    }
  }
  const css = read("public/landing/v20/app.css");
  assert.doesNotMatch(css, /JetBrains|monospace|text-transform:uppercase/, "the site's own type: no code face, no capitals");
});

test("Discover says what it does today and marks what is not built yet as coming soon", () => {
  for (const lang of SITE_LANGS) {
    const html = render("discover", lang), d = I18N_APP[lang];
    const today = (/<section class="today"[\s\S]*?<\/section>/.exec(html) || [""])[0];
    for (const k of ["today_1", "today_2", "today_3", "today_4"]) assert.ok(today.includes(d[k]), `${lang}: ${k} is listed`);
    for (const k of ["today_5", "today_6"]) assert.match(today, new RegExp(`<li class="soon"><em data-i18n="today_soon">${d.today_soon}</em><span data-i18n="${k}">${d[k]}</span>`), `${lang}: ${k} is marked coming soon`);
  }
});

test("the words added for the rest of the site exist in every language and keep the house rules", () => {
  const keys = Object.keys(I18N_APP.en);
  for (const lang of SITE_LANGS) {
    assert.deepEqual(Object.keys(I18N_APP[lang]).sort(), [...keys].sort(), `${lang} has every key`);
    for (const [k, v] of Object.entries(I18N_APP[lang])) assert.doesNotMatch(v, /[\u2013\u2014\u00b7]/, `${lang} ${k}: no long dash, no middle dot`);
  }
  const copy = read("lib/my/copy.js");
  const line = /login_unavailable_h: \[([^\]]+)\]/.exec(copy)[1];
  assert.equal(line.split('", "').length, 3, "the 'opens soon' heading is in three languages");
});

test("every page's link card is a 1200 x 630 picture that exists, in its own language", () => {
  for (const lang of SITE_LANGS) {
    const cards = [["home", renderLanding(lang, "v20", OFF)], ...[...SITE_PAGE_NAMES, "verify"].map((n) => [n, render(n, lang)])];
    for (const [name, html] of cards) {
      const src = (/<meta property="og:image" content="https:\/\/voltmira\.com([^"]+)"/.exec(html) || [])[1];
      assert.ok(src, `${lang} ${name}: has a link card`);
      assert.equal(src, ogCard(name, lang), `${lang} ${name}: the card is its own`);
      const { w, h } = jpegSize(ROOT + "public" + src);
      assert.deepEqual([w, h], [1200, 630], `${lang} ${name}: 1200 x 630`);
    }
  }
});

test("My VoltMira uses the site's type and colours: no code face for labels, the cream ground, the orange key action", () => {
  const css = read("public/vm/my.css");
  const block = css.slice(css.indexOf("One product (2026-12-22)"));
  assert.ok(block.length > 100, "the one-product block is there");
  assert.match(block, /--fm:var\(--f\)/);
  assert.match(block, /--bg-2:#F6F3EB/);
  assert.match(block, /--amber:#E88B42/);
  assert.match(read("app/my/layout.jsx"), /\/vm\/my\.css\?v=23/, "the new stylesheet is asked for, not a cached one");
});
