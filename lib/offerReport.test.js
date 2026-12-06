// The offer report (lib/offerReport.js), its route (lib/offerReportRoute.js) and the comparison of offers (lib/offerCompare.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { FORBIDDEN_CLAIMS } from "@voltmira/engine/evidence";
import { assessOffer } from "./assessOffer.js";
import { renderReportHtml } from "./offerReport.js";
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
    const label = html.indexOf('<div class="lb" role="figure"'), questions = html.indexOf(`<h2>${t("as_q_h")}</h2>`);
    assert.ok(label > 0 && label < questions, `${lang}: the label comes before the questions`);
    assert.ok(html.includes('class="lb-keybox"') && html.includes(t("lb_key_h")), `${lang}: with its key`);
    assert.ok(html.includes(".rb-claim{"), `${lang}: and its styles inline (the document loads nothing)`);
  }
  const { readFileSync } = await import("node:fs");
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /r === "\/api\/offer-report" \? \["\.\/app\/_landing\/verify\.html"\]/);
});
