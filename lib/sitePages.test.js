// lib/sitePages.test.js: the served homepage (v13) and the pages that grew out of it (/discover, /sun, /insights, /faq, /methodology). Every page renders in every
// language with nothing left unfilled, every file it asks for is on disk, both doors are on the homepage, and the design rules hold.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { renderLanding, landingCsp, DEFAULT_DESIGN } from "./landing.js";
import { renderSitePage, SITE_PAGE_NAMES } from "./sitePages.js";
import { SITE_PATHS, SITE_LANGS, allPagePaths } from "./sitePaths.js";
import { discoverFor, verifyFor } from "./my/links.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const onDisk = (p) => fs.existsSync(path.join(ROOT, "public", p.split("?")[0]));
const all = () => [...SITE_LANGS.map((l) => [`home:${l}`, renderLanding(l)]), ...SITE_PAGE_NAMES.flatMap((n) => SITE_LANGS.map((l) => [`${n}:${l}`, renderSitePage(n, l)]))];

test("the served homepage is v19, and every page renders in every language with no placeholder or include left", () => {
  assert.equal(DEFAULT_DESIGN, "v19");
  for (const [name, html] of all()) {
    assert.deepEqual(html.match(/__[A-Za-z_]+__|<!--INCLUDE:[^>]*-->|<!--SEO-->/g) || [], [], name);
    assert.match(html, new RegExp(`<html[^>]*lang="${name.split(":")[1]}"`), name);
    assert.ok(!html.includes("\r"), `${name}: LF only, as hashed`);
    assert.ok(landingCsp(html, false).includes("script-src 'self'"), name);
  }
});

test("every file a page asks for is on disk, and every page has a route file", () => {
  for (const [name, html] of all()) {
    for (const m of html.matchAll(/(?:src|href)="(\/(?:landing|vm)\/[^"\s,]+)/g)) assert.ok(onDisk(m[1]), `${name}: ${m[1]}`);
    for (const m of html.matchAll(/(\/landing\/[^\s,"]+\.(?:webp|avif))\s+\d+w/g)) assert.ok(onDisk(m[1]), `${name}: ${m[1]}`);
  }
  for (const p of allPagePaths()) {
    if (/^\/(en|ru)?$/.test(p) || /verify$/.test(p)) continue;
    assert.ok(fs.existsSync(path.join(ROOT, "app", p, "route.js")), `route for ${p}`);
  }
});

test("v16 (the previous homepage, kept to roll back to) has its sections and both doors on the first screen, in each language's own address", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v16");
    for (const id of ["hero", "start", "questions", "outage", "sample", "pricing", "trust", "closing"]) assert.ok(html.includes(`id="${id}"`), `${l}: #${id}`);
    assert.equal((html.match(/<section/g) || []).length, 8, `${l}: eight sections`);
    // the first screen takes the offer itself, and still offers both ways in: type the numbers, or find the right system
    assert.ok(/<section class="hero[^"]*" id="hero"[\s\S]*?data-drop data-verify="[^"]+"[\s\S]*?<\/section>/.test(html), `${l}: the first screen takes the offer`);
    assert.ok(html.includes(`id="goVerify" data-quick href="${SITE_PATHS.verify[l]}#quick"`) && html.includes(`id="goDiscover" href="${SITE_PATHS.discover[l]}"`), `${l}: the two doors`);
    assert.equal((html.match(/class="q8"/g) || []).length, 8, `${l}: the eight questions`);
    for (const f of ["sample-", "report-"]) assert.ok(html.includes(`/landing/v16/sample/${f}${l}`), `${l}: the sample report in this language`);
    assert.ok(html.includes(`id="goSun" href="${SITE_PATHS.sun[l]}"`), `${l}: the way to the instrument`);
    assert.ok(!/id="ckForm"|id="dial"|id="euBars"/.test(html), `${l}: the tools and the instrument are on their own pages`);
    assert.equal(discoverFor(l), SITE_PATHS.discover[l]);
    assert.equal(verifyFor(l), SITE_PATHS.verify[l]);
  }
});

test("the tools and the instrument kept their parts when they moved", () => {
  const d = renderSitePage("discover", "en");
  for (const id of ["ckForm", "ckAddr", "ckRun", "sheet", "shTag", "saveBox", "sampleData", "jsStrings"]) assert.ok(d.includes(`id="${id}"`), `discover: #${id}`);
  const s = renderSitePage("sun", "ro");
  for (const id of ["dial", "dialSvg", "dialChips", "dialT", "dialMonths", "sunData"]) assert.ok(s.includes(`id="${id}"`), `sun: #${id}`);
  assert.equal(JSON.parse(/id="sunData">([\s\S]*?)<\/script>/.exec(s)[1]).year, 1214);
  assert.ok(renderSitePage("insights", "ru").includes('id="euBars"'));
  assert.equal(JSON.parse(/"@type":"FAQPage"[\s\S]*?(?=\n<\/script>)/.exec(renderSitePage("faq", "ro"))[0].replace(/^/, '{"@context":"https://schema.org",')).mainEntity.length >= 9, true);
});

test("VoltMira is free: the price panel says 0 for homeowners and installers alike, and nothing is for sale", () => {
  const cur = { ro: "lei", en: "MDL", ru: "лей" };
  for (const l of SITE_LANGS) {
    const html = renderLanding(l);
    const panel = /<div class="v19-free" id="pricing">[\s\S]*?<\/div>\s*<\/div>/.exec(html)?.[0] || "";
    assert.ok(panel, `${l}: the panel is there`);
    assert.ok(panel.includes(`<p class="v19-zero">0 <small data-i18n="v19_cur">${cur[l]}</small></p>`), `${l}: one price, zero`);
    assert.ok(!/[1-9]\d*\s?<small[^>]*>(MDL|lei|лей)/.test(html), `${l}: no price above zero anywhere on the page`);
    assert.match(html, /<section class="v19-studio" id="studio"[\s\S]*?href="\/login(\?lang=[a-z]{2})?"/, `${l}: installers have their way into VoltMira Studio`);
    assert.ok(!/paddle|checkout|buy now|not on sale/i.test(html), `${l}: nothing sold, nothing pending sale`);
  }
});

test("the design rules hold on every page: no em dash, check mark, bullet or status dot; a middle dot only inside кВт·ч or кВт·год", () => {
  for (const [name, html] of all()) {
    const s = html.replace(/кВт·(?:ч|год)/g, "").replace(/<script type="application\/(?:ld\+)?json"[\s\S]*?<\/script>/g, "");
    for (const [what, ch] of Object.entries({ "em dash": "—", "check mark": "✓", "heavy check": "✔", bullet: "•", "middle dot": "·" })) assert.ok(!s.includes(ch), `${name}: ${what}`);
  }
});
