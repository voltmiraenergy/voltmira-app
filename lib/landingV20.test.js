// Homepage v20 (built 2026-12-22 on branch landing-v20-two-doors, brought here on 2026-12-23 from the backup voltmira-backup-2026-12duet):
// the two-door page. My VoltMira and VoltMira Studio right under the hero, then why VoltMira exists, Discover, Verify, how it works, the data
// it is built on and a last call. The homepage since 2026-12-23 (DEFAULT_DESIGN in lib/landing.js), with the site's own header and footer;
// the preview addresses send the visitor home while it is, so the page is never served twice.
// These tests keep it whole: every language renders with no placeholder left, every link goes to a page that exists, the language menu
// points at the homepages, both sign-ins open in the language being read, My VoltMira is only offered where it can work, the header and
// footer are the site's own (styled by the generated frame.css), and the copy keeps the house rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderLanding, landingCsp, dictFor, previewResponse, DEFAULT_DESIGN, PREVIEW_DESIGN, LANGS, OFFER_LINE, offerLineAt } from "./landing.js";
import { SITE_LANGS, SITE_PATHS, PREVIEW_PATHS } from "./sitePaths.js";
import { renderSitePage } from "./sitePages.js";
import { I18N_V20 } from "../app/_landing/i18n-v20.mjs";
import { buildFrameCss, FRAME_OUT, FRAME_SOURCES } from "../scripts/v20-frame-css.mjs";
import { PRODUCTION_LIMITS, assessEnergy } from "./assessEnergy.js";
import { goodOffer, ctxOf, F } from "./assessFixtures.testutil.js";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");
const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", ANALYSIS_SIGNING_SECRET: "s".repeat(40), NODE_ENV: "test" };
const OFF = { NODE_ENV: "test" };
const markup = () => read("app/_landing/landing-v20.html");
const headerOf = (html) => /<header class="nav(?: has-me)?" id="siteNav">([\s\S]*?)<\/header>/.exec(html)?.[1] || "";
const footerOf = (html) => /<footer id="siteFoot">([\s\S]*?)<\/footer>/.exec(html)?.[1] || "";
const doorsOf = (html) => /<section class="doors" id="pricing"[\s\S]*?<\/section>/.exec(html)?.[0] || "";

test("v20 is the homepage (since 2026-12-23) and renders in every language with nothing left unfilled; the preview addresses send the visitor home", () => {
  assert.equal(DEFAULT_DESIGN, "v20", "the homepage changes only on the user's word");
  assert.equal(PREVIEW_DESIGN, "v20");
  assert.equal(renderLanding("ro", undefined, OFF), renderLanding("ro", "v20", OFF), "the homepage is this page");
  for (const l of LANGS) {
    for (const env of [ON, OFF]) {
      const html = renderLanding(l, "v20", env);
      assert.deepEqual(html.match(/__[A-Za-z_]+__|<!--INCLUDE:[^>]*-->|<!--\/?(?:MY|WIDGET)_O(?:N|FF)-->|\{\{\w+\}\}/g) || [], [], `${l}: no placeholder`);
      assert.match(html, new RegExp(`<html[^>]*lang="${l}"`), `${l}: document language`);
      assert.ok(landingCsp(html, false).includes("script-src 'self'"), `${l}: policy`);
    }
  }
  // "no page dubling" (the user, 2026-12-23): while the preview design is the homepage design, its addresses are not a second copy of it
  for (const l of SITE_LANGS) {
    const res = previewResponse(l);
    assert.equal(res.status, 307, `${l}: the preview address sends the visitor on`);
    assert.equal(res.headers.get("location"), SITE_PATHS.home[l], `${l}: to the homepage in the same language`);
  }
});

test("the two doors sit right under the hero: My VoltMira for homeowners, VoltMira Studio for engineers, each to its real pages and at 0 MDL", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", ON);
    const hero = html.indexOf('<section class="hero"'), doors = html.indexOf('<section class="doors" id="pricing"');
    assert.ok(hero > 0 && doors > hero, `${l}: the doors come straight after the hero`);
    assert.equal((html.slice(hero + 1, doors).match(/<section\b/g) || []).length, 0, `${l}: nothing between them`);
    const my = (/<article class="door door-my[\s\S]*?<\/article>/.exec(html) || [""])[0];
    const st = (/<article class="door door-st[\s\S]*?<\/article>/.exec(html) || [""])[0];
    assert.ok(my.includes(`href="${SITE_PATHS.discover[l]}"`), `${l}: the homeowners' door opens Discover`);
    assert.ok(my.includes(`href="${SITE_PATHS.verify[l]}"`), `${l}: the homeowners' door opens Verify`);
    assert.ok(my.indexOf("My VoltMira") > 0 && st.indexOf("VoltMira Studio") > 0, `${l}: each door carries its product's name`);
    assert.ok(/href="\/login\?lang=[a-z]{2}"/.test(st) && /href="\/login\?lang=[a-z]{2}&mode=signup"/.test(st), `${l}: Studio's door leads to the engineers' sign-in and new account, in this language`);
    for (const door of [my, st]) assert.match(door, /<p class="door-price">0<small>MDL<\/small><\/p>/, `${l}: each door says what it costs`);
    const sx = (/<section class="sx" id="studio"[\s\S]*?<\/section>/.exec(html) || [""])[0];
    assert.match(sx, /\/landing\/v17\/studio-(en|ro|ru)-1400\.webp/, `${l}: the Studio section shows the dashboard`);
    assert.ok(sx.includes('href="/demo"'), `${l}: the Studio section leads to the demo`);
    assert.ok(!html.includes("<!--SAMPLE_LABEL-->") && html.includes('class="lb'), `${l}: Verify's section shows the engine's real label`);
    assert.ok(html.includes(`href="/my/login?lang=${l}"`), `${l}: My VoltMira opens its sign-in where it works, in the language being read`);
    assert.ok(my.includes(`href="/my/login?lang=${l}&mode=signup"`), `${l}: the homeowners' door opens a new account too, as Studio's does`);
  }
});

// "Free" left the header and the footer on 2026-12-23 (the user: "remove this"); the two doors still say it once, under both
test("no \"Free\" link in the header or the footer; the two doors say it once, under both", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", OFF);
    const free = SITE_PATHS.home[l] === "/" ? "/#pricing" : SITE_PATHS.home[l] + "#pricing";
    assert.ok(!headerOf(html).includes(`href="${free}"`) && !footerOf(html).includes(`href="${free}"`), `${l}: no "Free" in the header or the footer`);
    assert.ok(!html.includes('data-i18n="v6_nav_pricing"'), `${l}: the menu word is gone`);
    assert.equal((html.match(/\bid="pricing"/g) || []).length, 1, `${l}: one place it lands`);
    assert.equal((doorsOf(html).match(/class="doors-foot/g) || []).length, 1, `${l}: the free line under the doors`);
  }
});

test("the language menu points at the three homepages, and no link leads to a preview address", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", OFF);
    const paths = [...html.matchAll(/data-path="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(paths, ["ro", "en", "ru"].map((k) => SITE_PATHS.home[k]), `${l}: the language menu`);
    for (const p of Object.values(PREVIEW_PATHS)) assert.ok(!html.includes(`href="${p}"`) && !html.includes(`href="${p}#`), `${l}: no link to ${p}`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://voltmira\\.com${l === "ro" ? "/" : "/" + l}"`), `${l}: canonical on the homepage`);
    assert.ok(!/<meta name="robots"[^>]*noindex/.test(html), `${l}: open to search`);
  }
});

test("the header and the footer are the site's own: the same partials as every other page, styled by frame.css, which is up to date", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", ON), faq = renderSitePage("faq", l, ON);
    assert.equal((html.match(/<header\b/g) || []).length, 1, `${l}: one header`);
    assert.equal((html.match(/<footer\b/g) || []).length, 1, `${l}: one footer`);
    // the same menus, entries and footer links as a page of the site (only which entry is the current page differs)
    const links = (s) => [...s.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(links(headerOf(html)), links(headerOf(faq).replace(/ aria-current="page"/g, "")), `${l}: the header's links are the site's`);
    assert.deepEqual(links(footerOf(html)), links(footerOf(faq)), `${l}: the footer's links are the site's`);
    assert.ok(!/class="foot"|class="acct-menu"|class="lgm|id="nav"|data-nav=/.test(html), `${l}: nothing of the page's former header and footer is left`);
  }
  const page = markup();
  assert.match(page, /<link rel="stylesheet" href="\/landing\/v20\/frame\.css\?v=\d+">/, "the frame's stylesheet");
  assert.ok(page.indexOf("/landing/v12/site.js") > 0 && page.indexOf("/landing/v12/site.js") < page.indexOf("/landing/v20/home20.js"), "the site's script drives the menus, before the page's own");
  assert.match(page, /<body class="v20" data-own-motion>/, "the page reveals its sections itself (site.js leaves them alone)");
  assert.match(read("public/landing/v12/site.js"), /hasAttribute\("data-own-motion"\)/);
  // frame.css is generated from the site's stylesheets; editing one of them without running the script fails here
  const lf = (s) => s.replace(/\r\n?/g, "\n");
  assert.equal(lf(read(FRAME_OUT)), lf(buildFrameCss((p) => read(p))), "public/landing/v20/frame.css is out of date: run node scripts/v20-frame-css.mjs");
  const css = read(FRAME_OUT);
  for (const block of css.replace(/^\/\*[\s\S]*?\*\//, "").matchAll(/(^|[{}])\s*([^{}@;]+)\{/g)) {
    for (const sel of block[2].split(",").map((s) => s.trim()).filter(Boolean)) {
      if (/^(from|to|\d+%)$/.test(sel)) continue;
      assert.ok(/#siteNav|#siteFoot|^html\.nav-lock\b/.test(sel), `every rule of the frame is scoped to the header or the footer: ${sel}`);
    }
  }
  for (const f of FRAME_SOURCES) assert.ok(fs.existsSync(ROOT + f), f);
});

test("where My VoltMira cannot work, the doors say it opens soon and offer no sign-in that cannot work", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", OFF);
    assert.ok(html.includes('class="soon"'), `${l}: an honest "soon" on the door`);
    const menu = /<div class="nv-group nv-acct">([\s\S]*?)<\/div>/.exec(headerOf(html))?.[1] || "";
    assert.ok(menu.includes(`href="/my/login?lang=${l}"`), `${l}: My VoltMira in the account menu (its sign-in page says when accounts are not open)`);
    assert.ok(menu.includes(`href="/login?lang=${l}"`), `${l}: the installers' sign-in in the account menu`);
    assert.ok(!doorsOf(html).includes('href="/my/login'), `${l}: the My VoltMira door offers no sign-in that cannot work`);
  }
  assert.match(read("lib/my/copy.js"), /login_unavailable_h:/, "/my/login says so when accounts are not open");
});

test("every key of the markup has a Romanian and a Russian line, and the copy keeps the house rules", () => {
  const keys = new Set([...markup().matchAll(/data-i18n(?:-alt|-aria)?="(\w+)"/g)].map((m) => m[1]));
  for (const l of ["ro", "ru"]) {
    // v20's own lines first, v17's under them (the free line under the doors, fr_h and fr_foot, is v17's on purpose)
    const d = dictFor(l, "v20");
    for (const k of keys) assert.ok(d[k], `${l}: ${k}`);
    for (const [k, v] of Object.entries(I18N_V20[l])) {
      assert.ok(!/[\u2014\u2013]/.test(v), `${l}: ${k} has no long dash`);
      assert.ok(!v.includes("\u00b7") || v.includes("кВт·ч"), `${l}: ${k} has no middle dot`);
    }
  }
  for (const l of ["ro", "en", "ru"]) for (const k of ["meta_title", "meta_desc", "og_title"]) assert.ok(I18N_V20[l][k], `${l}: ${k}`);
});

test("every file the page asks for is on disk, and nothing loads from another site", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", ON);
    for (const m of html.matchAll(/(?:src|href)="(\/landing\/[^"\s?]+)/g)) assert.ok(fs.existsSync(ROOT + "public" + m[1]), m[1]);
    for (const m of html.matchAll(/(\/landing\/[^\s,"]+\.(?:webp|avif|jpg))\s+\d+w/g)) assert.ok(fs.existsSync(ROOT + "public" + m[1]), m[1]);
    assert.ok(fs.existsSync(`${ROOT}public/landing/v20/og/og-${l}.jpg`), `${l}: the link preview card`);
    assert.deepEqual(html.match(/<(?:script|link|img)[^>]+(?:src|href)="https?:\/\/(?!voltmira\.com)[^"]+"/g) || [], [], "no outside resource");
  }
  for (const f of ["fonts/inter-latin", "fonts/inter-tight-latin", "fonts/jetbrains-mono-latin", "fonts/jetbrains-mono-cyrillic"]) assert.ok(fs.existsSync(`${ROOT}public/landing/v8/${f}.woff2`), f);
});

// (the site's footer, since 2026-12-23 the homepage's too, leaves the demo to the header's installers' menu and to the Studio section above it)
test("the footer reaches every page of the site in its language, the installers' sign-in and every legal page", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", ON);
    const links = [...footerOf(html).matchAll(/href="([^"]+)"/g)].map((m) => m[1].split("#")[0]);
    for (const [key, byLang] of Object.entries(SITE_PATHS)) assert.ok(links.includes(byLang[l]), `${l}: the footer reaches ${key}`);
    for (const app of ["/login", "/privacy", "/terms", "/refunds", "/cookies", "/credits"]) assert.ok(links.some((h) => h === app || h.startsWith(app + "?")), `${l}: the footer reaches ${app}`);
    assert.ok(/<a\b[^>]*\shref="\/demo"/.test(headerOf(html)) &&/<section class="sx" id="studio"[\s\S]*?href="\/demo"/.test(html), `${l}: the demo, from the header and the Studio section`);
  }
});

// Offer D (2026-12-23, the user: "make it more interactive"): the visitor sets a fourth promise for the demonstration roof, and the card
// places it by the offer check's own rule. The range and both limits come from the engine's record of that roof, never from the page.
const sampleProduction = () => JSON.parse(read("app/_landing/sample-assessment.json")).assessment.records.find((r) => r.id === "energy.production");

// the three offers (2026-12-24): one still line in place of the cards, Offer D and the 25-year chart (the user: "this is also horrible")
const offersOf = (html) => /<section class="offers"[\s\S]*?<\/section>/.exec(html)?.[0] || "";
const pctOf = (html, re) => Number(re.exec(html)?.[1]);
const LOCALE = { ro: "ro-RO", ru: "ru-RU", en: "en-GB" };

test("the three offers sit on one line drawn from the engine's own record of this roof: its range, Offer A's own promise, one scale", () => {
  const rec = sampleProduction();
  assert.equal(rec.rule.parameters.claimSlack, PRODUCTION_LIMITS.claimSlack, "the demonstration roof was checked with today's limit over the range");
  assert.equal(rec.rule.parameters.lowSlack, PRODUCTION_LIMITS.lowSlack, "...and today's limit under it");
  assert.equal(rec.result.claimedKwh, OFFER_LINE.a, "Offer A is the demonstration offer's own promise");
  const [lo, hi] = rec.result.range;
  assert.ok(OFFER_LINE.min < Math.min(OFFER_LINE.b, lo) && OFFER_LINE.max > Math.max(OFFER_LINE.c, hi), "the scale holds the range and all three promises");
  assert.ok(!/class="(oc|och|ch-svg|od-r)\b/.test(markup()) && !/id="od[A-Z]/.test(markup()), "the cards, the chart and Offer D are gone");
  for (const l of SITE_LANGS) {
    const html = offersOf(renderLanding(l, "v20", ON));
    assert.ok(html && !/__OL_/.test(html), `${l}: every position is written in`);
    assert.ok(!/<script/.test(html) && !/<input/.test(html), `${l}: a still drawing, nothing to move`);
    const band = /class="ol-band" style="left:([\d.]+)%;width:([\d.]+)%"/.exec(html);
    assert.ok(band, `${l}: the range band`);
    assert.equal(Number(band[1]), offerLineAt(lo), `${l}: the band starts at our range's low end`);
    assert.ok(Math.abs(Number(band[1]) + Number(band[2]) - offerLineAt(hi)) < 0.02, `${l}: ...and ends at its high end`);
    const marks = [...html.matchAll(/class="ol-m" style="left:([\d.]+)%"><b>([ABC])<\/b>/g)].map((m) => [m[2], Number(m[1])]);
    assert.deepEqual(Object.fromEntries(marks), { A: offerLineAt(OFFER_LINE.a), B: offerLineAt(OFFER_LINE.b), C: offerLineAt(OFFER_LINE.c) }, `${l}: each promise at its place`);
    // the figures under the track are on the same scale as the marks, in the page's language
    const nf = new Intl.NumberFormat(LOCALE[l], { maximumFractionDigits: 0 });
    const ticks = [...html.matchAll(/<span style="left:(\d+)%?">([^<]+)<\/span>/g)].map((m) => [Number(m[1]), m[2]]);
    assert.deepEqual(ticks, [0, 25, 50, 75, 100].map((x) => [x, nf.format(OFFER_LINE.min + (OFFER_LINE.max - OFFER_LINE.min) * x / 100)]), `${l}: the scale's figures`);
    // the words say the same figures: each row's promise, and our range
    const rows = [...html.matchAll(/<li><span class="ol-l" aria-hidden="true">([ABC])<\/span><span class="ol-n"[^>]*>[^<]+<\/span><b[^>]*>([^<]+)<\/b><em class="(v-[a-z]+)"[^>]*>([^<]+)<\/em><\/li>/g)];
    assert.equal(rows.length, 3, `${l}: three rows in words`);
    for (const [, k, fig] of rows) assert.ok(fig.includes(nf.format(OFFER_LINE[k.toLowerCase()])), `${l}: Offer ${k} says ${fig}`);
    const rangeWords = /data-i18n="v23_band_v">([^<]+)</.exec(html)?.[1] || "";
    assert.ok(rangeWords.includes(nf.format(lo)) && rangeWords.includes(nf.format(hi)), `${l}: the range in words is the engine's (${rangeWords})`);
    assert.match(html, /class="ol-plot" aria-hidden="true"/, `${l}: the drawing repeats the rows, so a screen reader reads the rows`);
  }
});

test("each offer's verdict on the line is the engine's own, and never more than a question", () => {
  const rec = sampleProduction();
  const [lo, hi] = rec.result.range;
  // the engine on a roof of its own tests: its range is the same share of its expected yield as the demonstration roof's (0.92 to 1.08),
  // so a promise scaled by the two expected yields gets the answer the demonstration roof would give it
  const prod = (kwh) => assessEnergy(ctxOf(goodOffer((o) => { o.claims.annualKwh = F(kwh); }))).find((r) => r.id === "energy.production");
  const k = prod(8000).result.expectedKwh / rec.result.expectedKwh;
  const want = { A: ["prod_in_range", "v-ok", "v23_a_v"], B: ["prod_in_range", "v-calm", "v23_b_v"], C: ["prod_above", "v-ask", "v23_c_v"] };
  for (const [key, [code, tone, words]] of Object.entries(want)) {
    const v = OFFER_LINE[key.toLowerCase()];
    const eng = prod(Math.round(v * k));
    assert.equal(eng.code, code, `Offer ${key} (${v} kWh a year): the engine says ${eng.code}`);
    assert.notEqual(eng.outcome, "fail", "the engine never fails a promise on production alone");
    assert.match(markup(), new RegExp(`<em class="${tone}" data-i18n="${words}">`), `Offer ${key}: ${tone}, ${words}`);
  }
  // B is under the range but within the caution the engine allows; C over it but within the claim limit: a question, never a red verdict
  assert.ok(OFFER_LINE.b < lo && OFFER_LINE.b > lo * (1 - PRODUCTION_LIMITS.lowSlack));
  assert.ok(OFFER_LINE.c > hi && OFFER_LINE.c < hi * (1 + PRODUCTION_LIMITS.claimSlack));
  assert.ok(OFFER_LINE.a >= lo && OFFER_LINE.a <= hi);
  const css = read("public/landing/v20/home20.css");
  assert.match(css, /\.v-ok\{color:#22694B\}\.v-calm\{color:var\(--text\)\}\.v-ask\{color:#9A4F12\}/, "green, plain ink, amber: nothing red");
});

// VoltMira today (redrawn on the night of 2026-12-24; the user, of two phones in a bordered box, Studio's shown at its sign-in: "remove the
// square and the studio tab make sure there is a dashboard not just the login"): one picture per phone (scripts/today-photo.mjs), standing
// free on the page. These tests hold it to that: the homeowner's phone in the page's language and for this state of the accounts, Studio's
// showing its dashboard; every file there, in both formats and three widths, of the drawing's own shape; the example data said to be
// example data; no box, no script, nothing dimmed and nothing moving.
const todayOf = (html) => /<section class="today" id="today"[\s\S]*?<\/section>/.exec(html)?.[0] || "";
const textOf = (html) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ");
const phonesOf = (html) => [...todayOf(html).matchAll(/<figure class="td-p (td-my|td-st) rv">([\s\S]*?)<\/figure>/g)].map((m) => ({ which: m[1], html: m[2] }));
const cssOfToday = () => {
  const css = read("public/landing/v20/home20.css");
  return css.slice(css.indexOf("/* ===== 2b. VoltMira today"));
};
// the picture script's own numbers, read from its source (importing it would load the browser and the image library)
const photoScript = () => {
  const src = read("scripts/today-photo.mjs");
  const size = /TODAY_SIZE = \{ w: (\d+), h: (\d+) \}/.exec(src);
  const widths = /TODAY_WIDTHS = \[([\d, ]+)\]/.exec(src);
  const names = /TODAY_NAMES = \[([^\]]+)\]/.exec(src);
  assert.ok(size && widths && names, "the picture script states its size, its widths and its pictures");
  return { w: Number(size[1]), h: Number(size[2]), widths: widths[1].split(",").map(Number), names: names[1].split(",").map((x) => x.trim().replace(/"/g, "")) };
};
// a WebP's own width and height, from its first chunk (lossy VP8, lossless VP8L or extended VP8X)
const webpSize = (p) => {
  const b = fs.readFileSync(ROOT + p);
  assert.equal(b.toString("ascii", 0, 4) + b.toString("ascii", 8, 12), "RIFFWEBP", `${p} is a WebP`);
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8L") { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};

test("VoltMira today sits between the doors and why VoltMira exists: a phone for each product, the homeowner's in the page's language and with an account only where accounts work, Studio's on its dashboard", () => {
  const P = photoScript();
  for (const l of SITE_LANGS) {
    const on = renderLanding(l, "v20", ON), off = renderLanding(l, "v20", OFF);
    assert.ok(todayOf(on) && todayOf(off), `${l}: the section is there`);
    assert.ok(on.indexOf('class="doors"') < on.indexOf('id="today"') && on.indexOf('id="today"') < on.indexOf('class="why"'), `${l}: right after the doors`);
    for (const [page, kind, other] of [[on, "account", "label"], [off, "label", "account"]]) {
      const h = todayOf(page), phones = phonesOf(page);
      assert.deepEqual(phones.map((p) => p.which), ["td-my", "td-st"], `${l} ${kind}: two phones, the homeowner's first as the doors are`);
      [`${kind}-${l}`, "studio"].forEach((name, i) => {
        const p = phones[i].html;
        const files = [...p.matchAll(/\b(?:src|srcset)="([^"]+)"/g)].flatMap((m) => m[1].split(",").map((x) => x.trim().split(/\s+/)[0]));
        assert.equal((p.match(/<img /g) || []).length, 1, `${l} ${name}: one picture`);
        assert.deepEqual([...new Set(files)].sort(), P.widths.flatMap((w) => ["avif", "webp"].map((x) => `/landing/v20/today/today-${name}-${w}.${x}`)).sort(), `${l} ${name}: its own picture, in three widths and two formats`);
        for (const f of files) assert.ok(fs.existsSync(ROOT + "public" + f), `${l}: ${f} exists`);
        assert.ok(p.includes(`width="${P.w}" height="${P.h}"`), `${l} ${name}: the page reserves the drawing's own shape`);
        assert.match(p, /loading="lazy"/, `${l} ${name}: fetched only when the visitor comes near it`);
      });
      assert.ok(!h.includes(`today-${other}-`), `${l} ${kind}: not the other state's picture`);
      // each phone named under itself in the doors' own words
      assert.match(phones[0].html, /<figcaption><b class="kick dark">My VoltMira<\/b><span data-i18n="v21_dm_for">/, `${l}: the homeowner's phone is named`);
      assert.match(phones[1].html, /<figcaption><b class="kick dark">VoltMira Studio<\/b><span data-i18n="v21_ds_for">/, `${l}: Studio's phone is named`);
      const words = textOf(h) + " " + [...h.matchAll(/\balt="([^"]*)"/g)].map((m) => m[1]).join(" ");
      assert.ok(!/[\u2014\u2013\u2713\u2714]/.test(words), `${l}: no long dash, no tick`);
      assert.ok(!words.replace(/кВт·ч/g, "").includes("\u00b7"), `${l}: no middle dot`);
      assert.ok(!words.includes("%"), `${l}: no win rate or any other rate put in words`);
      assert.ok(!/\bhref=|<button|<script/.test(h), `${l}: still pictures, nothing to press`);
    }
  }
});

test("VoltMira today says what is shown: the sign-up by password, never a code; Studio's dashboard in the demo, its clients and amounts said to be examples", () => {
  const T = { en: [/password/, /dashboard/, /demo\b/, /\bexamples?\b/], ro: [/parol/, /panoul de bord/i, /\bdemo\b/, /\bexempl[eu]\b/], ru: [/пароль/, /панел[ьи]\S* управления/i, /демо/, /пример/] };
  for (const l of SITE_LANGS) {
    const [password, dashboard, demo, example] = T[l];
    const [my, st] = phonesOf(renderLanding(l, "v20", ON)), [myOff, stOff] = phonesOf(renderLanding(l, "v20", OFF));
    const alt = (p) => /\balt="([^"]*)"/.exec(p.html)[1], cap = (p) => /<small[^>]*>([\s\S]*?)<\/small>/.exec(p.html)[1];
    // the account's screen is the new one: an e-mail and a password; what is typed in it is an example
    assert.match(alt(my), password, `${l}: the description says password`);
    assert.doesNotMatch(alt(my) + cap(my), /\bcode\b|\bcod\b|(?<!\p{L})код(?!\p{L})/iu, `${l}: and no code`);
    assert.match(cap(my), example, `${l}: the address in it is an example`);
    // Studio's picture is the demo's dashboard; the names and sums readable in it are invented, and the page says so under it
    for (const p of [st, stOff]) {
      assert.match(alt(p), dashboard, `${l}: the dashboard, not the sign-in`);
      assert.match(cap(p), dashboard, `${l}: said under the phone too`);
      assert.match(cap(p), demo, `${l}: it is the demo's`);
      assert.match(cap(p), example, `${l}: its clients and amounts are examples`);
    }
    // where accounts are off nothing speaks of one
    assert.ok(!/v27_td_(alt|cap)_a/.test(myOff.html) && !/v27_td_(alt|cap)_l/.test(my.html), `${l}: each state with its own words`);
    if (l !== "en") {
      const W = I18N_V20[l], page = todayOf(renderLanding(l, "v20", ON));
      for (const k of ["v25_td_h", "v25_td_p"]) assert.ok(page.includes(W[k]), `${l}: ${k} in the page's language`);
      assert.deepEqual([alt(my), cap(my), alt(myOff), cap(myOff), alt(st), cap(st)], [W.v27_td_alt_a, W.v27_td_cap_a, W.v27_td_alt_l, W.v27_td_cap_l, W.v27_td_alt_s, W.v27_td_cap_s], `${l}: descriptions and captions in the page's language`);
    }
  }
  // one dashboard for all three pages: a demo company speaks one language, so the English and Russian pages say which one it is
  assert.match(phonesOf(renderLanding("en", "v20", ON))[1].html, /in Romanian/);
  assert.match(phonesOf(renderLanding("ru", "v20", ON))[1].html, /на румынском/);
});

test("VoltMira today's pictures exist for every phone, in both formats and three widths, of the drawing's own shape and light enough", () => {
  const P = photoScript();
  assert.deepEqual([...P.names].sort(), [...SITE_LANGS.flatMap((l) => [`account-${l}`, `label-${l}`]), "studio"].sort(), "the homeowner's phone per language and state, Studio's once");
  for (const name of P.names) {
    for (const w of P.widths) {
      const base = `public/landing/v20/today/today-${name}-${w}`;
      assert.deepEqual(webpSize(base + ".webp"), [w, Math.round((w * P.h) / P.w)], `${base}.webp: ${w} wide, the drawing's shape`);
      for (const x of ["avif", "webp"]) { const kb = fs.statSync(ROOT + `${base}.${x}`).size / 1024; assert.ok(kb > 5 && kb < 260, `${base}.${x}: ${kb.toFixed(0)} KB`); }
    }
  }
  const left = fs.readdirSync(ROOT + "public/landing/v20/today").filter((f) => !P.names.some((n) => P.widths.some((w) => f === `today-${n}-${w}.avif` || f === `today-${n}-${w}.webp`)));
  assert.deepEqual(left, [], "only the pictures the page can ask for");
});

test("VoltMira today stands free on the page: no box, frame or card, no script, nothing dimmed or moving, and its words above the light", () => {
  const css = cssOfToday().replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(css.length > 200, "the section's styles");
  assert.ok(!/\bborder(?!-radius)|box-shadow|outline/.test(css), "no frame round the phones and no card under them (each picture carries its own shadow)");
  const grounds = [...css.matchAll(/([^{}]+)\{[^{}]*\bbackground:([^;}]+)/g)].map((m) => [m[1].trim(), m[2]]);
  assert.deepEqual(grounds.map(([sel]) => sel), [".today", ".td-pair::before", ".td-st figcaption b::before"], "the page's paper, the soft light, Studio's green mark");
  assert.match(grounds[1][1], /^radial-gradient\(closest-side,#FFFFFF 0%,.*rgba\(255,255,255,0\) 100%\)$/, "the light has gone out before it reaches its own edge, so it draws no square");
  assert.ok(!/(?<![\w-])opacity|transition|animation|transform|filter|grayscale/.test(css), "nothing dimmed, greyed or moving");
  assert.ok(!/border-radius/.test(css), "no rounded corner");
  assert.match(css, /\.td-copy\{position:relative;z-index:1/, "the headline stands above the light");
  assert.match(css, /\.td-pair::before\{[^}]*z-index:0[^}]*pointer-events:none/, "the light stays behind and takes no press");
  assert.match(css, /@media \(min-width:620px\)\{\s*\.td-pair\{grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/, "side by side from 620 px, one under the other on a phone");
  const src = read("public/landing/v20/home20.js");
  for (const w of ['querySelector(".td', "tdShow", "td-st", "td-pp", "is-live"]) assert.ok(!src.includes(w), `no player left in the script: ${w}`);
});
