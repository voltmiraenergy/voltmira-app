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

test("the served homepage is v20 (since 2026-12-23), and every page renders in every language with no placeholder or include left", () => {
  assert.equal(DEFAULT_DESIGN, "v20");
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

// since 2026-12-23 (v20) the two doors (#pricing) say it: each says 0 MDL, and the line under them says everything is free. The menu's "Free"
// link pointed here until the user removed it the same day.
test("VoltMira is free: the two doors show both products at 0 MDL, and nothing is for sale", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l);
    const panel = /<section class="doors" id="pricing"[\s\S]*?<\/section>/.exec(html)?.[0] || "";
    assert.ok(panel, `${l}: the doors are there`);
    assert.equal((panel.match(/>0<small>MDL<\/small>/g) || []).length, 2, `${l}: homeowners and installers, both at 0`);
    assert.ok(!/[1-9]\d*<small>MDL/.test(html), `${l}: no price above zero anywhere on the page`);
    assert.ok(panel.includes(`href="${SITE_PATHS.discover[l]}"`) && panel.includes(`href="${SITE_PATHS.verify[l]}"`), `${l}: the homeowners' door opens the free tools`);
    assert.match(panel, /href="\/login\?lang=[a-z]{2}"/, `${l}: the installers' door opens VoltMira Studio`);
    assert.match(panel, /class="doors-foot/, `${l}: the line that says everything is free`);
    assert.ok(!/paddle|checkout|buy now|not on sale/i.test(html), `${l}: nothing sold, nothing pending sale`);
  }
});

test("the design rules hold on every page: no em dash, check mark, bullet or status dot; a middle dot only inside кВт·ч or кВт·год", () => {
  for (const [name, html] of all()) {
    const s = html.replace(/кВт·(?:ч|год)/g, "").replace(/<script type="application\/(?:ld\+)?json"[\s\S]*?<\/script>/g, "");
    for (const [what, ch] of Object.entries({ "em dash": "—", "check mark": "✓", "heavy check": "✔", bullet: "•", "middle dot": "·" })) assert.ok(!s.includes(ch), `${name}: ${what}`);
  }
});

test("the Sun page's twelve months keep apart on a phone: the first letter alone under each bar, its figure small enough", () => {
  // found by the overlap sweep of 2026-12-24: "Февр", "Март" and "Апр" ran into each other at 360 px, and so did the figures above the bars
  const js = fs.readFileSync(path.join(ROOT, "public/landing/v12/dial.js"), "utf8"), css = fs.readFileSync(path.join(ROOT, "public/landing/v20/app.css"), "utf8");
  assert.match(js, /const \[first, \.\.\.rest\] = Array\.from\(monthName\(i\)\); return first \+ "<u>" \+ rest\.join\(""\) \+ "<\/u>";/, "the letter apart from the rest of the name");
  assert.match(css, /\.mb u\{text-decoration:none\}/, "the rest of the name is not underlined on a wide screen");
  assert.match(css, /@media \(max-width:480px\)\{\.mb\{font-size:\.74rem\}\.mb u\{display:none\}\.mb b\{font-size:\.64rem;/, "the letter alone on a phone");
});

test("no served page says an account has no password or is a code (since 2026-12-24 a My VoltMira account is an e-mail and a password)", () => {
  const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", ANALYSIS_SIGNING_SECRET: "s".repeat(40), NODE_ENV: "production" };
  const served = [...SITE_LANGS.map((l) => [`home:${l}`, renderLanding(l, undefined, ON)]), ...SITE_PAGE_NAMES.flatMap((n) => SITE_LANGS.map((l) => [`${n}:${l}`, renderSitePage(n, l, ON)]))];
  const NO_PW = /no password|without a password|fără parolă|без пароля|email and a code|e-mail și un cod|e-mail и код/i;
  for (const [name, html] of served) {
    // (the Verify reader's advice about password-protected Excel files is about the file, not the account)
    const t = html.replace(/password-protected[^<]*/g, "").replace(/protejat cu parolă[^<]*/g, "").replace(/с паролем[^<]*/g, "");
    assert.ok(!NO_PW.test(t), `${name}: "${(t.match(NO_PW) || [])[0]}"`);
  }
  const privacy = fs.readFileSync(path.join(ROOT, "app/(legal)/privacy/page.jsx"), "utf8");
  assert.ok(!/no password|sign-in code/i.test(privacy), "the privacy policy");
  assert.match(privacy, /a password you choose/, "the privacy policy says what an account is");
});
