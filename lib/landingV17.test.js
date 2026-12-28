// The v17 page (Batch 6, redrawn in Batch 7, 2026-12-05; the homepage from 2026-12-06 until 2026-12-23, when v20 took over; kept on disk to roll
// back to): My VoltMira and VoltMira Studio side by side. The preview addresses are never indexed and never in the sitemap; the locked parts
// (photo cards, solar band and pledges, free panel) are v16's byte for byte.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderLanding, dictFor, LANGS, PREVIEW_DESIGN } from "./landing.js";
import { PREVIEW_PATHS, allPagePaths, SITE_PATHS } from "./sitePaths.js";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");

function section(html, id) {
  const i = html.indexOf(`id="${id}"`);
  if (i < 0) return null;
  const start = html.lastIndexOf("<section", i);
  let depth = 0;
  const re = /<section\b|<\/section>/g;
  re.lastIndex = start;
  for (let m; (m = re.exec(html));) { depth += m[0] === "</section>" ? -1 : 1; if (depth === 0) return html.slice(start, re.lastIndex); }
  return null;
}

test("v17 still renders by name as a homepage: indexable, canonical on the home address; /preview stays out of search and the sitemap", () => {
  const listed = allPagePaths();
  for (const p of Object.values(PREVIEW_PATHS)) assert.ok(!listed.includes(p), `${p} is not a site page`);
  for (const l of LANGS) {
    const html = renderLanding(l, "v17");
    assert.deepEqual(html.match(/<meta name="robots"[^>]*>/g) || [], l === "uk" ? ["<meta name=\"robots\" content=\"noindex, follow\">"] : [], `${l}: indexable (Ukrainian stays out of search, as before)`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://voltmira.com${SITE_PATHS.home[l] === "/" ? "/" : SITE_PATHS.home[l]}"`), `${l}: canonical is the homepage`);
    assert.ok(!html.includes("__SELF_"), `${l}: no unfilled language-menu placeholder`);
    if (l !== "uk") assert.ok(html.includes(`data-path="${SITE_PATHS.home[l]}"`), `${l}: the language menu points at the homepages`);
  }
  const conf = read("next.config.mjs");
  assert.match(conf, /source: "\/preview", headers: noIndexHeaders/);
  assert.match(conf, /source: "\/:lang\(en\|ru\)\/preview", headers: noIndexHeaders/);
  // Ukrainian was removed on 2026-12-06: its old addresses go to the homepage, and no route serves them
  assert.match(conf, /\{ source: "\/uk", destination: "\/", permanent: true \}/);
  assert.match(conf, /\{ source: "\/uk\/:path\*", destination: "\/", permanent: true \}/);
  assert.ok(!fs.existsSync(ROOT + "app/uk"), "no Ukrainian route");
});

test("each preview address has its route, and the proxy treats it as a public page with its own policy", () => {
  // the route serves PREVIEW_DESIGN, or sends the visitor home while that is the homepage design itself (lib/landing.js previewResponse)
  for (const [lang, p] of Object.entries(PREVIEW_PATHS)) {
    const route = read(`app${p}/route.js`);
    assert.match(route, new RegExp(`previewResponse\\("${lang}"\\)`), p);
  }
  const proxy = read("proxy.js");
  assert.match(proxy, /PUBLIC_PAGES = new Set\(\[[^\]]*\.\.\.PREVIEW_PAGES/);
  assert.match(proxy, /LANDING = new Set\(\[[^\]]*\.\.\.PREVIEW_PAGES/);
});

test("two products side by side, in every language: My VoltMira's three needs and VoltMira Studio", () => {
  for (const l of LANGS) {
    const html = renderLanding(l, "v17");
    assert.ok(html.includes('<h3 class="p17-name" id="pHome">My VoltMira</h3>'), `${l}: the homeowners' product, by its name`);
    assert.ok(html.includes('<h3 class="p17-name" id="pPro">VoltMira Studio</h3>'), `${l}: the installers' product, by its name`);
    const needs = [...html.matchAll(/<a class="need" href="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(needs.length, 3, `${l}: three needs for the home`);
    assert.equal(needs[0], SITE_PATHS.discover[l], `${l}: I want panels`);
    assert.equal(needs[1], SITE_PATHS.verify[l] + "#quick", `${l}: I got an offer`);
    assert.ok(["/my/login", SITE_PATHS.sun[l]].includes(needs[2]), `${l}: I already have panels`);
    // the Studio card is built like the homeowners' one (Batch 9, 2026-12-06): three rows of what it does, one way in, the demo as a
    // plain link, and no screenshot crop (the whole app is in #studio below)
    const card = html.slice(html.indexOf('id="pPro"'), html.indexOf("</section>", html.indexOf('id="pPro"')));
    assert.equal((card.match(/<span class="does-t"/g) || []).length, 3, `${l}: three things Studio does`);
    assert.match(card, /<a class="btn btn-amber" href="\/login\?lang=[a-z]{2}"/, `${l}: the way into VoltMira Studio`);
    assert.match(card, /<a class="p17-demo" href="\/demo"/, `${l}: the demo, as a plain link`);
    assert.ok(!/<img|btn-ghost|p17-more|p17-peek/.test(card), `${l}: no screenshot crop, no second button, no extra link`);
    assert.ok(html.includes('id="studio"') && !html.includes('id="montaj"'), `${l}: the Studio section is there, under its new name`);
    assert.ok((html.match(/<a class="btn btn-amber" href="\/login\?lang=[a-z]{2}"/g) || []).length >= 2, `${l}: the way into VoltMira Studio`);
    assert.ok(!/VoltMira Montaj/.test(html), `${l}: no old name`);
  }
});

// the headline (Batch 11, 2026-12-06, the user's own words): "Soarele e gratuit, VoltMira la fel." in the big type, one half per line.
// The calmer line under it and the note under the address were taken out on 2026-12-20, at the user's request.
test("the headline: the sun and VoltMira are free, in big type, and nothing after it, in every language", () => {
  for (const l of LANGS) {
    const html = renderLanding(l, "v17");
    const m = /<h1 id="h1"[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    const big = [...m[1].matchAll(/<span class="h17-l">([^<]+)<\/span>/g)].map((x) => x[1]);
    const deck = [...m[1].matchAll(/<span class="h17-d">([^<]+)<\/span>/g)].map((x) => x[1]);
    assert.equal(big.length, 2, `${l}: two lines in the big type`);
    assert.ok(big[0].endsWith(",") && big[1].endsWith(".") && big[1].includes("VoltMira"), `${l}: ${big.join(" | ")}`);
    assert.ok(big.every((s) => s.split(" ").length <= 4), `${l}: each big line is short: ${big.join(" | ")}`);
    assert.equal(deck.length, 0, `${l}: no calmer line under the big type`);
    assert.ok(!html.includes('id="heroNote"') && !html.includes("h18-note"), `${l}: no note under the address`);
    assert.ok(!html.includes('class="hero-sub"'), `${l}: no second line saying "free" again under the headline`);
  }
  assert.match(renderLanding("ro", "v17"), /<h1 id="h1"[^>]*><span class="h17-l">Soarele e gratuit,<\/span> <span class="h17-l">VoltMira la fel\.<\/span><\/h1>/);
  assert.match(renderLanding("en", "v17"), /<h1 id="h1"[^>]*><span class="h17-l">The sun is free,<\/span> <span class="h17-l">and so is VoltMira\.<\/span><\/h1>/);
});

// the first screen (Batch 14, 2026-12-07): a silent video loop, wind turbines (D-Kuru, CC BY-SA 4.0) then solar panels over wheat (Tobi Kellner,
// CC0), both from Wikimedia Commons; the still frame is its first frame. The Batch 9 photo (Molgreen) stays on disk for the previous version.
test("the first screen: a still frame in every size it lists, the video files hero.js adds, a pause control and the credit", () => {
  const html = renderLanding("ro", "v17");
  const hero = /<section class="hero ph-hero h17 h18" id="hero"[\s\S]*?<\/section>/.exec(html)[0];
  const stills = [...new Set([...hero.matchAll(/\/landing\/v17\/video\/poster-\d+\.(?:avif|webp)/g)].map((m) => m[0]))];
  assert.equal(stills.length, 6, stills.join(", "));
  for (const f of stills) assert.ok(fs.existsSync(ROOT + "public" + f) && fs.statSync(ROOT + "public" + f).size > 15000, f);
  // the video is not in the served page (no autoplay before the visitor's settings are read): hero.js adds <base>.webm and <base>.mp4
  assert.ok(!/<source[^>]+\.(?:webm|mp4)/.test(hero), "no video source in the served HTML");
  for (const base of [/data-wide="([^"]+)"/.exec(hero)[1], /data-narrow="([^"]+)"/.exec(hero)[1]]) {
    for (const ext of ["webm", "mp4"]) {
      const f = ROOT + "public" + base + "." + ext;
      assert.ok(fs.existsSync(f), f);
      assert.ok(fs.statSync(f).size < 3.1e6, `${base}.${ext} stays under about 3 MB`);
    }
  }
  assert.match(hero, /<video class="h18-video" id="heroVideo" muted playsinline loop preload="none" aria-hidden="true"/);
  assert.match(hero, /<button type="button" class="h18-pause" id="heroPause" aria-pressed="false" hidden>/);
  // the credit is on /credits (linked from every footer), not over the video: the user asked for it there (2026-12-08)
  assert.ok(!/h18-credit|D-Kuru/.test(hero), "no credit line over the video");
  assert.match(read("app/_landing/partial-footer.html"), /<a href="\/credits"/);
  assert.match(hero, /<input class="h18-input" id="heroAddr"[^>]*data-addrpick="nomap"/);
  assert.match(html, /<script src="\/landing\/v17\/hero\.js\?v=\d+" defer><\/script>/);
  const credits = read("app/(legal)/credits/page.jsx");
  assert.match(credits, /author: "D-Kuru",\s*source: "Wikimedia Commons",\s*href: "https:\/\/commons\.wikimedia\.org\/wiki\/File:Wind_farms_Tattendorf[^"]+",\s*licence: CCBYSA4,/);
  assert.match(credits, /author: "Tobi Kellner",\s*source: "Wikimedia Commons",\s*href: "https:\/\/commons\.wikimedia\.org\/wiki\/File:Agrivoltaics_pilot_plant_at_Heggelbach_Farm_in_Germany_05\.webm",\s*licence: CC0,/);
  assert.match(credits, /author: "Molgreen"/, "the earlier first-screen photo keeps its credit (old link previews still show it)");
});

// "Free" left the shared menu on 2026-12-23 (the user: "remove this"); the logo still goes home
test("the logo goes to the homepage, which is this page, and the menu has no \"Free\" link", () => {
  for (const l of LANGS) {
    const html = renderLanding(l, "v17");
    const home = SITE_PATHS.home[l];
    assert.ok(html.includes(`class="logo" href="${home}"`), `${l}: the logo goes home`);
    assert.ok(!html.includes('data-i18n="v6_nav_pricing"'), `${l}: no "Free" in the menu`);
    assert.ok(!html.includes(`href="${PREVIEW_PATHS[l]}`), `${l}: no link back to the preview`);
  }
});

test("the language menu points at the three homepages", () => {
  const html = renderLanding("ro", "v17");
  const paths = [...html.matchAll(/data-path="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(paths, [SITE_PATHS.home.ro, SITE_PATHS.home.en, SITE_PATHS.home.ru]);
});

test("the locked parts are v16's, byte for byte, in every language", () => {
  for (const l of LANGS) {
    const a = renderLanding(l, "v16"), b = renderLanding(l, "v17");
    for (const id of ["start", "trust", "pricing"]) {
      const x = section(a, id);
      assert.ok(x && x.length > 500, `${l}: v16 has #${id}`);
      assert.equal(section(b, id), x, `${l}: #${id}`);
    }
  }
});

test("every line is translated, and the house rules hold", () => {
  const src = read("app/_landing/landing-v17.html");
  const keys = [...new Set([...src.matchAll(/data-i18n(?:-alt|-aria|-ph)?="([^"]+)"/g)].map((m) => m[1]))];
  // Ukrainian was removed sitewide on 2026-12-06 (/uk redirects to /), so lines added since then are translated into ro and ru only
  for (const l of ["ro", "ru"]) {
    const d = dictFor(l, "v17");
    assert.deepEqual(keys.filter((k) => d[k] == null), [], `${l}: lines with no translation`);
  }
  for (const l of LANGS) {
    const html = renderLanding(l, "v17").replace(/кВт·(?:ч|год)/g, "кВт-");
    for (const [name, re] of [["em dash", /—/], ["check mark", /[✓✔]/], ["middle dot", /·/], ["bullet", /•/], ["placeholder", /__[A-Z_]+__/]])
      assert.ok(!re.test(html), `${l}: ${name}`);
  }
});

test("the Studio screenshot is a real file in each language of the app", () => {
  for (const l of ["ro", "en", "ru"]) for (const w of [900, 1400]) {
    const f = `public/landing/v17/studio-${l}-${w}.webp`;
    assert.ok(fs.existsSync(ROOT + f) && fs.statSync(ROOT + f).size > 10000, f);
  }
  assert.ok(renderLanding("uk", "v17").includes("/landing/v17/studio-en-1400.webp"), "Ukrainian shows the English app");
});
