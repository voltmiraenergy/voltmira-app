// The homepage (design v11) in four languages: every string is worded, every price is the central one, every asset exists, the design's
// own rules hold, and the example on the page is the real code's output. A page like this fails quietly (an English sentence in a
// Romanian page, a price that says the old thing), so each of those is a test.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderLanding, LANGS, OFFERED, PATH_FOR, VERIFY_FOR, dictFor } from "./landing.js";
import { REPORTS } from "./reportPricing.js";
import { renderSitePage } from "./sitePages.js";
import { SITE_LANGS } from "./sitePaths.js";
import { CODES, OFFER_ITEMS } from "./quoteCheck.js";
import { analysisConfidence } from "./confidence.js";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const source = fs.readFileSync(root + "app/_landing/landing-v11.html", "utf8").replace(/\r\n?/g, "\n");
const css = fs.readFileSync(root + "public/landing/v11/landing-v11.css", "utf8");
const js = fs.readFileSync(root + "public/landing/v11/landing.js", "utf8");
const digits = (s) => String(s || "").replace(/\D/g, "");
const dataText = (html, key) => new RegExp(`data-i18n="${key}"[^>]*>([\\s\\S]*?)</`).exec(html)?.[1] || "";
const plain = (s) => String(s).replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const sample = JSON.parse(/<script type="application\/json" id="sampleData">\s*([\s\S]*?)\s*<\/script>/.exec(source)[1]);

test("every string the page uses is translated into Romanian, Russian and Ukrainian", () => {
  const keys = new Set();
  for (const m of source.matchAll(/\sdata-i18n(?:-ph|-alt|-aria)?="([^"]+)"/g)) keys.add(m[1]);
  assert.ok(keys.size > 400, "the page really is keyed (" + keys.size + ")");
  for (const lang of ["ro", "ru", "uk"]) {
    const d = dictFor(lang, "v11");
    const missing = [...keys].filter((k) => !d[k]);
    assert.deepEqual(missing, [], `${lang}: keys with no translation`);
  }
});

test("no translation leaves English behind in a page that is not English", () => {
  for (const lang of ["ro", "ru", "uk"]) {
    const html = renderLanding(lang, "v11");
    assert.ok(!/independent energy advisor/i.test(plain(html.replace(/<script[\s\S]*?<\/script>/g, ""))), `${lang}: the headline is translated`);
    assert.ok(!/Solar Quoting Software|fact-check|installers/i.test(/<title>([\s\S]*?)<\/title>/.exec(html)[1]), `${lang}: the title is the new one`);
  }
  // the headline, in the page's own language (v11: the sun costs nothing, offers do)
  assert.match(renderLanding("ro", "v11"), /data-i18n="v11_h_l1">Soarele nu costă nimic\.<\/span> <span class="l2" data-i18n="v11_h_l2">Ofertele, da\.</);
  assert.match(renderLanding("ru", "v11"), /data-i18n="v11_h_l1">Солнце ничего не стоит\.<\/span> <span class="l2" data-i18n="v11_h_l2">Предложения стоят\.</);
  assert.match(renderLanding("uk", "v11"), /data-i18n="v11_h_l1">Сонце нічого не коштує\.<\/span> <span class="l2" data-i18n="v11_h_l2">Пропозиції коштують\.</);
  assert.match(renderLanding("en", "v11"), /data-i18n="v11_h_l1">The sun costs nothing\.<\/span> <span class="l2" data-i18n="v11_h_l2">Offers do\.</);
});

test("the page words every code the quote check can answer with, and every label the script reads", () => {
  const ks = new Set([...source.matchAll(/data-k="([^"]+)"/g)].map((m) => m[1]));
  const need = [
    ...CODES.technical, ...CODES.production, ...CODES.sizing, ...CODES.financial, ...CODES.price, ...CODES.evidence, ...CODES.questions,
    ...CODES.notAssessed.map((k) => "na_" + k),
    ...OFFER_ITEMS.map((k) => "it_" + k),
    ...["insufficient", "low", "moderate", "high"].map((l) => "conf_" + l),
    ...["s", "se", "sw", "e", "w", "n"].map((d) => "dirn_" + d),
    ...["smaller", "recommended", "larger"].map((r) => "op_" + r),
    ...["g", "o", "r", "x"].map((v) => "vl_" + v),
    "scheme_md", "scheme_ro",
  ];
  // the "how to raise it" items are whatever the confidence rule can name
  const named = new Set(analysisConfidence({}).improve.concat(analysisConfidence({ offerItems: 1 }).improve, analysisConfidence({ bills: 3, place: "area" }).improve));
  for (const k of named) need.push("ci_" + k);
  assert.deepEqual(need.filter((k) => !ks.has(k)), [], "strings the page lacks");
  // and every T.name the script writes out exists
  const used = new Set([...js.matchAll(/\bT\.([a-z_0-9]+)/g)].map((m) => m[1]));
  assert.deepEqual([...used].filter((k) => !ks.has(k)), [], "T.<name> with no string");
});

// VoltMira is free (2026-12-05): the FAQ's cost answer names no price. The v11 page keeps its old price tiles and its
// own English answer as an archived design; it is no longer served, so the live FAQ page is what is checked.
test("the FAQ's cost answer says VoltMira is free and names no price, in every language", () => {
  const FREE = { ro: /gratuit/i, en: /free/i, ru: /бесплатн/i, uk: /безкоштовн/i };
  for (const lang of SITE_LANGS) { // the site pages are in Romanian, English and Russian
    // the answer has a version for when My VoltMira accounts are off (v8_f_a9_off); whichever is served is checked
    const a9 = plain(dataText(renderSitePage("faq", lang), "v8_f_a9(?:_off)?"));
    assert.match(a9, FREE[lang] || FREE.en, `${lang}: says free`);
    assert.equal(digits(a9), "", `${lang}: no price in the answer`);
    assert.ok(a9.includes("VoltMira Studio"), `${lang}: names the installers' product`);
  }
  assert.equal(REPORTS.compare.maxOffers, 3);
  // never a subscription, and nothing on the page asks for a card
  assert.ok(!/subscribe now|\/month|per month/i.test(source));
  assert.ok(!/type="(tel|password)"|card number/i.test(source));
});

test("the design's own rules hold in every language: no em dashes, check marks, status dots or approximate signs", () => {
  for (const lang of LANGS) {
    // the unit is written with a middle dot in Russian and Ukrainian, and only there
    const html = renderLanding(lang, "v11").replace(/кВт·(?:ч|год)/g, "кВт-");
    for (const [name, re] of [["em dash", /—/], ["en dash", /–/], ["check mark", /[✓✔]/], ["middle dot", /·/], ["bullet", /•/], ["approximately", /≈/]])
      assert.ok(!re.test(html), `${lang}: ${name}`);
  }
});

test("no cyan anywhere in the stylesheet", () => {
  const hsl = (hex) => {
    const n = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return { h: 0, s: 0 };
    const l = (mx + mn) / 2, s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s };
  };
  const cyan = [...new Set(css.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g))].filter((c) => { const { h, s } = hsl(c.slice(1)); return h >= 165 && h <= 200 && s > 0.3; });
  assert.deepEqual(cyan, []);
});

test("every file the page asks for is on disk: images, fonts, the stylesheet, the script and the link cards", () => {
  const exists = (p, what) => assert.ok(fs.existsSync(root + "public" + p), `${what}: ${p} is missing`);
  for (const f of [...css.matchAll(/url\((\/landing\/[^)]+)\)/g)].map((m) => m[1])) exists(f, "css");
  for (const lang of LANGS) {
    const html = renderLanding(lang, "v11");
    for (const m of html.matchAll(/(?:src|href)="(\/landing\/[^"\s,?]+)/g)) exists(m[1], lang);
    for (const m of html.matchAll(/(\/landing\/[^\s,"]+\.webp)\s+\d+w/g)) exists(m[1], lang);
    const card = new RegExp(`og:image" content="https://voltmira.com(/landing/v11/og/og-${lang}.jpg)"`).exec(html)?.[1];
    assert.ok(card, `${lang}: og:image names its own card`);
    exists(card, `${lang} card`);
  }
});

test("each language is its own document: canonical, hreflang, and a FAQ in that language", () => {
  const faqQuestions = (html) => [...html.matchAll(/<h3 data-i18n="v8_f_q\d+">([\s\S]*?)<\/h3>/g)].map((m) => plain(m[1]));
  const english = faqQuestions(renderLanding("en", "v11"));
  assert.equal(english.length, 9);
  for (const lang of LANGS) {
    const html = renderLanding(lang, "v11");
    assert.match(html, new RegExp(`<html[^>]*lang="${lang}"`));
    assert.equal((html.match(/hreflang="/g) || []).length, 4, `${lang}: the three offered languages and x-default`);
    assert.ok(!/hreflang="uk"/.test(html), `${lang}: Ukrainian is not offered`);
    const ld = JSON.parse(/<script type="application\/ld\+json">\s*(\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[\s\S]*?)<\/script>/.exec(html)[1]);
    assert.equal(ld.mainEntity.length, 9, `${lang}: the FAQ markup lists every question`);
    assert.deepEqual(ld.mainEntity.map((q) => q.name), faqQuestions(html), `${lang}: the FAQ markup is the visible FAQ`);
    if (lang !== "en") assert.notEqual(ld.mainEntity[0].name, english[0], `${lang}: not the English question`);
  }
});

test("the example on the page is the real check's output, and the static illustrations agree with it", () => {
  const q = sample.quote, p = q.production;
  assert.equal(q.dimensions.technical.verdict, "gray", "technical compatibility is never claimed");
  assert.equal(q.price.verdict, "gray", "the price is not judged");
  assert.equal(sample.estimate.options.length, 3, "three sizes");
  assert.ok(sample.estimate.baseline.annualLocal > 0, "and the cost of doing nothing");
  // the receipt in the method section uses these very numbers
  for (const lang of LANGS) {
    const html = renderLanding(lang, "v11");
    const range = digits(plain(dataText(html, "v8_rc_range_v")));
    assert.ok(range.includes(String(p.lowKwh)) && range.includes(String(p.highKwh)), `${lang}: the receipt quotes the real range`);
  }
  assert.match(source, new RegExp(`<b>${p.expectedKwh.toLocaleString("en-US")}</b>`), "the receipt's big number is the expected year");
  // the offer form starts as the offer in the example, and the example roof's first figures are the ones the page prints before any script runs
  assert.match(source, /id="vfProd"[^>]*value="8300"/, "the form's example offer is the example's offer");
  assert.equal(p.claimedKwh, 8300);
  const e = sample.estimate, rec = e.options.find((o) => o.role === "recommended");
  assert.match(source, new RegExp(`id="pkKw">${e.recommendedKw}<`), "the hero card shows the example's recommended size");
  assert.match(source, new RegExp(`id="pkProd">${e.prodKwh.toLocaleString("en-US")}<`), "and its production");
  assert.match(source, new RegExp(`id="pkPay">${e.payback.expc.toFixed(1)}<`), "and its expected payback");
  assert.match(source, new RegExp(`id="shProd" class="sk">${e.prodKwh.toLocaleString("en-US")}<`), "the report prints the same production");
  assert.match(source, new RegExp(`id="shUse" class="sk">${e.annualConsKwh.toLocaleString("en-US")}<`), "and the use it was sized for");
  assert.equal(rec.kw, e.recommendedKw, "the recommended option is the recommended size");
});

test("the homepage no longer speaks the installer-software language", () => {
  const html = renderLanding("en", "v11");
  for (const gone of ["quoting software", "fact-check", "per kW only on signed", "tracked proposal", "Start free</a>\n      <a class=\"btn btn-ghost btn-lg\" href=\"#check\""])
    assert.ok(!html.includes(gone), gone);
  assert.match(html, /Your independent energy advisor/);
  assert.match(html, /No commissions/);
});

test("Romanian is the page at the root, English is at /en, and every page names its own address", () => {
  const canonical = (lang) => /<link rel="canonical" href="([^"]+)"/.exec(renderLanding(lang, "v11"))[1];
  assert.equal(PATH_FOR.ro, "/");
  assert.equal(PATH_FOR.en, "/en");
  assert.equal(PATH_FOR.ru, "/ru");
  assert.equal(canonical("ro"), "https://voltmira.com/");
  assert.equal(canonical("en"), "https://voltmira.com/en");
  assert.equal(canonical("ru"), "https://voltmira.com/ru");
  for (const lang of OFFERED) {
    const html = renderLanding(lang, "v11");
    assert.match(html, /<link rel="alternate" hreflang="x-default" href="https:\/\/voltmira\.com\/">/);
    for (const l of OFFERED) assert.ok(html.includes(`hreflang="${l}" href="https://voltmira.com${PATH_FOR[l]}"`), `${lang}: lists ${l}`);
    assert.ok(!/name="robots"/.test(html), `${lang}: indexable`);
    assert.equal((html.match(/og:locale:alternate/g) || []).length, 2, `${lang}: the other two languages`);
  }
  assert.match(renderLanding("ro", "v11"), /og:locale" content="ro_RO"/);
  assert.match(renderLanding("en", "v11"), /<html[^>]*lang="en"/);
});

test("Ukrainian still renders for old links, but out of search and out of the menu", () => {
  const html = renderLanding("uk", "v11");
  assert.match(html, /<meta name="robots" content="noindex, follow">/);
  assert.match(html, /<html[^>]*lang="uk"/);
  for (const lang of LANGS) assert.ok(!/data-lang="uk"/.test(renderLanding(lang, "v11")), `${lang}: no Ukrainian in the menu`);
  const menu = (lang) => [...renderLanding(lang, "v11").matchAll(/data-lang="(\w+)" data-path="([^"]+)"/g)].map((m) => m[1] + m[2]).join(" ");
  assert.equal(menu("en"), "ro/ en/en ru/ru");
});

test("nothing on the page sends an email address anywhere: the sign-up form is off until its delivery is verified", () => {
  for (const lang of LANGS) {
    const html = renderLanding(lang, "v11");
    assert.ok(!/<form[^>]*id="notify"|type="email"|api\/waitlist/.test(html), `${lang}: no sign-up form`);
    assert.match(html, /href="mailto:voltmiraenergy@gmail\.com"/);
  }
  assert.ok(!js.includes("/api/waitlist"), "the script does not post to the waitlist");
});

test("the page never claims safety checks it does not have", () => {
  for (const lang of LANGS) assert.ok(!/safety warning|предупреждени\w* о безопасности|avertisment\w* (important\w* )?de siguran|попередженн\w* про безпек/i.test(plain(renderLanding(lang, "v11").replace(/<script[\s\S]*?<\/script>/g, ""))), lang);
});

test("a price with no sourced reference is described in the words the product promised", () => {
  assert.match(source, /Insufficient verified market data to assess this price\./);
  assert.ok(!/no sourced price list/i.test(source));
});

test("the quick check links to the proposal check in the visitor's language, and says only what is true about uploads", () => {
  for (const lang of LANGS) {
    const html = renderLanding(lang, "v11");
    assert.ok(!html.includes("__VERIFY__"), `${lang}: no placeholder left`);
    assert.ok(html.includes(`<a href="${VERIFY_FOR[lang]}"`), `${lang}: links to ${VERIFY_FOR[lang]}`);
    const route = VERIFY_FOR[lang] === "/verify" ? "app/verify/route.js" : `app${VERIFY_FOR[lang]}/route.js`;
    assert.ok(fs.existsSync(root + route), `${lang}: the page it opens exists (${route})`);
    // the privacy line is worded, names the AI service, and never says documents are stored or anonymous
    const line = plain(dataText(html, "v8_pv1_3"));
    assert.match(line, /Anthropic/, `${lang}: names where the text goes`);
    assert.ok(!/anonym|анонім|анонимн|anonimiz/i.test(line), `${lang}: no claim of anonymity`);
  }
});
