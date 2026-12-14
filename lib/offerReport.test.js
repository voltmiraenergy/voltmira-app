// The offer report (lib/offerReport.js), its route (lib/offerReportRoute.js) and the comparison of offers (lib/offerCompare.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { FORBIDDEN_CLAIMS } from "@voltmira/engine/evidence";
import { assessOffer } from "./assessOffer.js";
import { renderReportHtml, REPORT_VERSION, SECTION_OF } from "./offerReport.js";
import { verdictsOf, AREAS } from "./offerVerdicts.js";
import { handleOfferReport, handleReportStatus, reportEnabled } from "./offerReportRoute.js";
import { wordsFor } from "./verifyWords.js";
import { attestVerify } from "./my/attestRoutes.js";
import { compareOffers, MAX_COMPARE } from "./offerCompare.js";
import { fuzzInputs, goodOffer, SUN, SITE, USE, F } from "./assessFixtures.testutil.js";

const plain = (html) => html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');

test("the report renders every fuzz assessment in three languages: no hole, no bare key, no claim the product must not make, every finding and question", () => {
  for (const lang of ["ro", "ru", "en"]) {
    const t = wordsFor(lang);
    let n = 0;
    for (const input of fuzzInputs(4242, 30)) {
      const res = assessOffer({ ...input, today: "2026-12-03" });
      assert.equal(res.ok, true);
      const a = res.assessment;
      const html = renderReportHtml({ assessment: a, notices: { sun: "ok" }, offer: input.offer, site: input.site, id: "abcdef0123456789", lang, t, madeOn: "2026-12-03" });
      const text = plain(html);
      assert.ok(!/\{\w+\}/.test(text), `${lang} case ${n}: an unfilled placeholder`);
      assert.ok(!/NaN|undefined|\[object|Infinity/.test(text), `${lang} case ${n}`);
      assert.ok(!/\b(rc|qs|nt|mi|as|hl|rp|cp|fm|in)_[a-z0-9_]+\b/.test(text), `${lang} case ${n}: a key shown instead of words: ${(text.match(/\b(rc|qs|nt|mi|as|hl|rp|cp|fm|in)_[a-z0-9_]+\b/) || [])[0]}`);
      assert.ok(!FORBIDDEN_CLAIMS[lang].test(text), `${lang} case ${n}: a claim the product must not make`);
      assert.ok(!/[✓✔●•—·]/.test(text.replace(/кВт·ч/g, "")), `${lang} case ${n}: a banned glyph`);
      assert.equal((html.match(/class="rec"/g) || []).length, a.records.length, "every finding is in the report");
      assert.equal((html.match(/<li><span class="qt">/g) || []).length, a.questions.length, "every question is in the report");
      assert.ok(!/<script|<iframe|src="http/i.test(html), "the document loads nothing and runs nothing");
      n++;
    }
  }
});

test("the report escapes whatever the offer says", () => {
  const offer = goodOffer((o) => { o.seller = F('<img src=x onerror=alert(1)>Solar "SRL"'); });
  const a = assessOffer({ offer, site: { ...SITE, address: "<b>Str</b> 1" }, sun: SUN, use: USE, today: "2026-12-03" }).assessment;
  const html = renderReportHtml({ assessment: a, offer, site: { address: "<b>Str</b> 1" }, id: "x", lang: "ro", t: wordsFor("ro") });
  assert.ok(!/<img|<b>Str/.test(html));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;Solar &quot;SRL&quot;"));
});

const SECRET = "test-secret-that-is-long-enough-for-signing-0123456789";
const ENV = { REPORT_PDF: "on", ANALYSIS_SIGNING_SECRET: SECRET, CONSUMER_SUPABASE_URL: "http://127.0.0.1:54399", CONSUMER_SUPABASE_ANON_KEY: "anon-test-key", NODE_ENV: "test" };
const never = async () => false;
const post = (body) => new Request("http://localhost/api/offer-report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
function signed() {
  const offer = goodOffer();
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-03" }).assessment;
  const result = { assessment: a, notices: { sun: "ok" } };
  const attest = attestVerify({ env: ENV, offer, site: SITE, use: USE, tech: null, result });
  return { attest, result };
}

test("the report route: off unless switched on with a signing secret; then only for a result the check signed", async () => {
  assert.equal(reportEnabled({}), false);
  assert.equal(reportEnabled({ REPORT_PDF: "on", NODE_ENV: "production" }), false, "in production: no secret, no report");
  assert.equal(reportEnabled(ENV), true);
  assert.deepEqual(await (await handleReportStatus({ env: {} })).json(), { enabled: false });
  const off = await handleOfferReport(post({}), { env: {}, limited: never, render: async () => new Uint8Array() });
  assert.equal(off.status, 404);

  const s = signed();
  assert.ok(s.attest, "the test environment signs");
  let html = null;
  const ok = await handleOfferReport(post({ ...s, lang: "ru" }), { env: ENV, limited: never, render: async (h) => { html = h; return new Uint8Array([37, 80, 68, 70]); } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "application/pdf");
  assert.ok(/lang="ru"/.test(html));

  // the same envelope with a result changed by the browser is refused
  const forged = JSON.parse(JSON.stringify(s));
  forged.result.assessment.records[0].outcome = "ok";
  forged.result.assessment.records[0].code = "arith_lines_ok";
  forged.result.assessment.asOf = "2030-01-01";
  const bad = await handleOfferReport(post(forged), { env: ENV, limited: never, render: async () => new Uint8Array() });
  assert.equal(bad.status, 400);
  assert.deepEqual(await bad.json(), { error: "bad_attestation" });

  const noAttest = await handleOfferReport(post({ result: s.result }), { env: ENV, limited: never, render: async () => new Uint8Array() });
  assert.equal(noAttest.status, 400);
  const limited = await handleOfferReport(post(s), { env: ENV, limited: async () => true, render: async () => new Uint8Array() });
  assert.equal(limited.status, 429);
  const fails = await handleOfferReport(post(s), { env: ENV, limited: never, render: async () => { throw new Error("no chromium"); } });
  assert.deepEqual([fails.status, (await fails.json()).error], [500, "pdf_failed"]);
});

test("the comparison lines offers up on the same rows, ranks nothing, and says when they were checked for different homes", () => {
  const entry = (mutate, home) => { const offer = goodOffer(mutate); return { offer, assessment: assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-03" }).assessment, home }; };
  const home = { address: "Strada Exemplu 1, Chisinau", kind: "residential" };
  const a = entry(null, home), b = entry((o) => { o.stated.priceTotal = F(120000); o.topology = "on_grid"; }, home), c = entry((o) => { o.claims.annualKwh = F(20000); }, { ...home, address: "Alta 2" });
  const two = compareOffers([a, b]);
  assert.equal(two.columns.length, 2);
  assert.equal(two.sameHome, true);
  assert.equal(two.columns[1].price, 120000);
  for (const col of two.columns) {
    assert.ok(["hl_problem", "hl_clarify", "hl_clarify_doc_unknown", "hl_thin", "hl_all_clear"].includes(col.headline));
    assert.ok(!("rank" in col) && !("best" in col), "no ranking");
    assert.ok(col.expectedKwh && col.expectedKwh.length === 2);
  }
  const three = compareOffers([a, b, c]);
  assert.equal(three.sameHome, false, "a different address makes the offers not directly comparable");
  assert.equal(compareOffers([a, b, c, a]).columns.length, MAX_COMPARE);
  assert.deepEqual(compareOffers([]).columns, []);
});

test("the report leads with the offer label and its key, and its route ships the wording file it reads at run time", async () => {
  const offer = goodOffer();
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-03" }).assessment;
  for (const lang of ["ro", "ru", "en"]) {
    const t = wordsFor(lang);
    const html = renderReportHtml({ assessment: a, offer, site: { address: "Strada Exemplu 1" }, id: "x", lang, t });
    const label = html.indexOf('<div class="lb" role="figure"'), questions = html.indexOf(`<h3 class="qh"><span>${t("as_q_h")}</span></h3>`);
    assert.ok(label > 0 && label < questions, `${lang}: the label comes before the questions`);
    assert.ok(html.includes('class="lb-keybox"') && html.includes(t("lb_key_h")), `${lang}: with its key`);
    assert.ok(html.includes(".rb-claim{"), `${lang}: and its styles inline (the document loads nothing)`);
  }
  const { readFileSync } = await import("node:fs");
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /WORDED_ROUTES\.includes\(r\) \? \["\.\/app\/_landing\/verify\.html"\]/);
  const { WORDED_ROUTES, CHROMIUM_ROUTES } = await import("./pdfRoutes.mjs");
  assert.ok(WORDED_ROUTES.includes("/api/offer-report") && WORDED_ROUTES.includes("/api/my/analyses/[id]/report"));
  assert.ok(WORDED_ROUTES.every((r) => CHROMIUM_ROUTES.includes(r)));
});

// ---- Phase 8: the brief's outline
const sections = (t) => [1, 2, 3, 4, 5, 6, 7].map((n) => t("rp_s" + n + "_h"));

test("the report follows the outline: seven numbered sections in order, every area reported once in its section", () => {
  const offer = goodOffer();
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  for (const lang of ["ro", "ru", "en"]) {
    const t = wordsFor(lang);
    const html = renderReportHtml({ assessment: a, offer, site: SITE, id: "abc", lang, t, madeOn: "2026-12-14" });
    const at = sections(t).map((h) => html.search(new RegExp(`<h2( class="s1")?>${h.replace(/[.()]/g, "\\$&")}</h2>`)));
    assert.ok(at.every((x) => x > 0), `${lang}: every section is there`);
    assert.deepEqual([...at].sort((x, y) => x - y), at, `${lang}: in order`);
    // each area once, inside the section the outline gives it
    for (const id of AREAS) {
      const h3 = html.indexOf(`<h3><span>${t("ar_" + id)}</span>`);
      const n = SECTION_OF[id];
      assert.ok(h3 > at[n - 1] && (n === 7 || h3 < at[n]), `${lang}: ${id} is in section ${n}`);
    }
    assert.equal((html.match(/class="rec"/g) || []).length, a.records.length);
    assert.ok(html.includes(REPORT_VERSION) && html.includes(t("rp_made_check", { date: a.asOf }).replace(/\.\s*$/, "")), `${lang}: the versions and what it was made from`);
  }
});

test("the installer's figures and VoltMira's are kept apart, and every finding says what it rests on", () => {
  const offer = goodOffer();
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  const t = wordsFor("en");
  const html = renderReportHtml({ assessment: a, offer, site: SITE, id: "abc", lang: "en", t });
  const text = plain(html);
  // production and money each show the offer's figure beside VoltMira's, under their own headings
  assert.equal((html.match(new RegExp(`<span class="who">${t("rp_theirs").replace(/[()]/g, "\\$&")}</span>`, "g")) || []).length, 2);
  assert.equal((html.match(new RegExp(`<span class="who">${t("rp_ours")}</span>`, "g")) || []).length, 2);
  const prod = a.records.find((r) => r.id === "energy.production").result;
  assert.ok(text.includes(new Intl.NumberFormat("en").format(prod.expectedKwh)), "VoltMira's production");
  assert.ok(text.includes(new Intl.NumberFormat("en").format(offer.claims.annualKwh.value)), "the offer's production");
  // the system table is the installer's, with where each figure was read
  assert.ok(html.includes('<table class="sys">') && text.includes(t("kc_read", { n: 1 })));
  // every finding with an input or a source names it
  const refs = (html.match(/<p class="ref">/g) || []).length;
  const withBasis = a.records.filter((r) => (r.inputs || []).some((i) => ["proposal", "user_entered", "datasheet", "assumption"].includes(i.grade)) || (r.sources || []).some((s) => s && s.name)).length;
  assert.equal(refs, withBasis);
  assert.ok(text.includes(t("rp_ref_page", { n: 1 })) && text.includes("PVGIS 5.2"));
});

test("production by month: twelve bars on one scale, labelled by month in the report's language", () => {
  const offer = goodOffer();
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  const monthly = a.records.find((r) => r.id === "energy.production").result.monthlyKwh;
  for (const lang of ["ro", "ru", "en"]) {
    const html = renderReportHtml({ assessment: a, offer, site: SITE, id: "abc", lang, t: wordsFor(lang) });
    const bars = [...html.matchAll(/<rect x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.equal(bars.length, 12, lang);
    // every bar stands on the same baseline, and the tallest is the sunniest month
    const base = bars.map(([y, h]) => +(y + h).toFixed(0));
    assert.ok(base.every((b) => b === base[0]), `${lang}: one baseline`);
    const tallest = bars.map(([, h]) => h).indexOf(Math.max(...bars.map(([, h]) => h)));
    assert.equal(tallest, monthly.indexOf(Math.max(...monthly)));
    const jan = new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2021, 0, 15)));
    assert.ok(html.includes(`>${jan}</text>`), `${lang}: months named in the language`);
  }
});

test("money in three scenarios, and its length follows what was found: without the use there is no table, only what is missing", () => {
  const offer = goodOffer();
  const t = wordsFor("ro");
  const full = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  const html = renderReportHtml({ assessment: full, offer, site: SITE, id: "abc", lang: "ro", t });
  assert.ok(html.includes('<table class="money">'));
  for (const k of ["worst", "central", "best"]) assert.ok(html.includes(`<th class="num">${t("sn_" + k)}</th>`));
  const noUse = assessOffer({ offer, site: SITE, sun: SUN, use: { kwhYear: null, billMonth: null }, today: "2026-12-14" }).assessment;
  const thin = renderReportHtml({ assessment: noUse, offer, site: SITE, id: "abc", lang: "ro", t });
  assert.ok(!thin.includes('<table class="money">'));
  assert.ok(thin.includes(t("rp_money_none")));
  // without the sun nothing is drawn for production, and nothing breaks
  const noSun = assessOffer({ offer, site: SITE, sun: null, use: USE, today: "2026-12-14" }).assessment;
  const dark = renderReportHtml({ assessment: noSun, offer, site: SITE, id: "abc", lang: "ro", t });
  assert.ok(!dark.includes("<rect x=") && !/NaN|undefined/.test(plain(dark)));
});

test("a report made from a saved check says so, and the summary never reads better than the weakest area", () => {
  const offer = goodOffer();
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  const t = wordsFor("en");
  const html = renderReportHtml({ assessment: a, offer, site: SITE, id: "abc", lang: "en", t, saved: { on: "2026-12-10" } });
  assert.ok(html.includes(t("rp_made_saved", { date: "2026-12-10" })));
  const v = verdictsOf(a);
  const weakest = v.areas.find((x) => x.label === v.worst);
  assert.ok(html.includes(t("rp_final", { area: t("ar_" + weakest.id), label: t("lb_" + weakest.label) })));
});

test("the report's sentences name the figures they compare: lines with VAT, values read but not yet confirmed, a rating said once", () => {
  const t = wordsFor("en");
  // the lines (60,806 before VAT, 72,967.2 with it) against a stated total of 80,000: the gap is to the sum with VAT, and the sentence says so
  const off = goodOffer((o) => { o.stated.priceTotal = F(80000); });
  const a = assessOffer({ offer: off, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  const text = plain(renderReportHtml({ assessment: a, offer: off, site: SITE, id: "abc", lang: "en", t }));
  assert.ok(text.includes("The line totals (60,806 MDL, 72,967.2 MDL with VAT) do not add up to the stated total of 80,000 MDL; they are 8.8 % apart."), "both sums and the gap between the closer one and the total");
  // a value read from page 1 that nobody has confirmed is cited as that, not as a bare assumption
  const unconf = goodOffer((o) => { o.stated.priceTotal = F(80000, { confirmed: false }); });
  const b = assessOffer({ offer: unconf, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  const t2 = plain(renderReportHtml({ assessment: b, offer: unconf, site: SITE, id: "abc", lang: "en", t }));
  assert.ok(t2.includes(t("rp_ref_page_unconf", { n: 1 })));
  // a line whose name already carries its rating does not repeat it
  const named = goodOffer((o) => { const l = o.lines.find((x) => x.category === "inverter"); l.maker = null; l.model = null; l.description = "Hybrid inverter 6 kW"; l.unitRating = F(6); l.ratingUnit = "kW"; });
  const c = assessOffer({ offer: named, site: SITE, sun: SUN, use: USE, today: "2026-12-14" }).assessment;
  const t3 = plain(renderReportHtml({ assessment: c, offer: named, site: SITE, id: "abc", lang: "en", t }));
  assert.ok(/Hybrid inverter 6 kW\s/.test(t3) && !/6 kW 6 kW/.test(t3));
});
