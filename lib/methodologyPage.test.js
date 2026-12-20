// lib/methodologyPage.test.js: the methodology page (A6, 2026-12-15) says what the check does, in the product's own words. It names the seven
// areas and the five labels exactly as /verify shows them, in every language; it lists the seven kinds of source from the strongest, what a check
// can and cannot tell, and the four steps of a correction, with the same mailbox the "Report a mistake" link writes to; every line on it is
// translated (a key missing from the dictionary silently shows English); and the old "four questions" method is gone from the page and its
// description.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderSitePage, pageDict } from "./sitePages.js";
import { SITE_LANGS } from "./sitePaths.js";
import { AREAS, LABELS } from "./offerVerdicts.js";
import { MISTAKE_TO } from "./offerSummary.js";
import { VERIFY_RO } from "../app/_landing/i18n-verify-ro.mjs";
import { VERIFY_RU } from "../app/_landing/i18n-verify-ru.mjs";

const read = (p) => fs.readFileSync(new URL(`../app/_landing/${p}`, import.meta.url), "utf8");
const SRC = read("page-methodology.html");
const VERIFY_HTML = read("verify.html");
const verifyEn = (k) => new RegExp(`data-i18n="vf_js_${k}">([^<]*)<`).exec(VERIFY_HTML)?.[1];
const VERIFY = { en: verifyEn, ro: (k) => VERIFY_RO[`vf_js_${k}`], ru: (k) => VERIFY_RU[`vf_js_${k}`] };
const section = (html, id) => new RegExp(`<section[^>]* id="${id}"[\\s\\S]*?</section>`).exec(html)?.[0] || "";
const textOf = (s) => s.replace(/<[^>]+>/g, "").trim();
const items = (block, tag) => [...block.matchAll(new RegExp(`<${tag} class="src-list[^"]*"[^>]*>([\\s\\S]*?)</${tag}>`, "g"))].flatMap((m) => [...m[1].matchAll(/<li>[\s\S]*?<\/li>/g)].map((x) => x[0]));
const names = (lis) => lis.map((li) => textOf(/<b[^>]*>([\s\S]*?)<\/b>/.exec(li)[1]));

test("the seven areas are named as /verify names them, in its order, in every language", () => {
  // AREAS order: document, production, fit, financial, completeness, equipment, technical; the page's mth_ar1..7 follow it
  for (const l of SITE_LANGS) {
    const html = renderSitePage("methodology", l);
    const list = /<ul class="dims" id="areas">([\s\S]*?)<\/ul>/.exec(html)?.[1] || "";
    const got = [...list.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1]);
    assert.deepEqual(got, AREAS.map((a) => VERIFY[l](`ar_${a}`)), `${l}: the area names`);
  }
});

test("the five labels are named as /verify names them, with the never-better-than-the-worst rule, in every language", () => {
  for (const l of SITE_LANGS) {
    const html = section(renderSitePage("methodology", l), "labels");
    assert.deepEqual(names(items(html, "ul")), LABELS.map((x) => VERIFY[l](`lb_${x}`)), `${l}: the label names`);
    assert.equal((html.match(/<li data-i18n="mth_lb_r\d"|<li>/g) || []).length, 7, `${l}: five labels and the two rules`);
  }
  assert.match(section(SRC, "labels"), /never better than the worst finding/);
  assert.match(section(SRC, "labels"), /Missing information never earns a good label/);
});

test("where a figure comes from: the seven kinds, the strongest first, and what may be marked as a contradiction", () => {
  const ev = section(SRC, "evidence");
  assert.deepEqual(names(items(ev, "ol")), ["The maker", "The installer's offer", "Public data", "You", "A calculation", "An assumption", "Unknown"]);
  assert.match(ev, /read from it automatically counts as an assumption until you confirm it/, "a value read by the reader is an assumption until confirmed");
  assert.match(ev, /only as strong as the weakest/);
  assert.match(ev, /Production, savings and payback are never marked that way on their own/);
  for (const l of SITE_LANGS) {
    const html = section(renderSitePage("methodology", l), "evidence");
    assert.equal(items(html, "ol").length, 7, `${l}: seven kinds`);
    assert.ok(html.includes(VERIFY[l]("lb_clarify")), `${l}: the money area's label is named as /verify names it`);
  }
});

test("what a check can and cannot tell, the reader's state, and the status list that matches what is built", () => {
  const lim = section(SRC, "limits");
  const lists = [...lim.matchAll(/<ul class="pv-list">([\s\S]*?)<\/ul>/g)].map((m) => (m[1].match(/<li /g) || []).length);
  assert.deepEqual(lists, [6, 6], "six things it can tell, six it cannot");
  for (const words of [/approved and connected/, /No price is judged/, /Nobody from VoltMira visits the site/, /credited in Moldova/, /never changes a result/]) assert.match(lim, words);
  assert.match(lim, /has not yet been tested on real offers/, "the automatic reader is not presented as tested");
  const [now, dev, plan] = [...lim.matchAll(/<article[^>]*>\s*<span class="st (st-ok|st-dev|st-plan)"[\s\S]*?<\/article>/g)].map((m) => m[0]);
  assert.ok(now && dev && plan, "three columns");
  assert.match(now, /seven areas/);
  assert.match(now, /up to three offers side by side/, "the comparison is built, so it is not planned");
  assert.match(dev, /tested on real offers/);
  assert.doesNotMatch(dev, /Equipment library/, "the register is built");
  assert.doesNotMatch(plan, /three offers|Smart-meter/, "built things are not planned");
});

test("a correction: four steps, the mailbox of the Report a mistake link, and no time promised", () => {
  const fix = section(SRC, "corrections");
  assert.deepEqual(names(items(fix, "ol")), ["You tell us", "We find the cause", "We correct it", "You run it again"]);
  assert.doesNotMatch(fix, /\b(hours?|days?|weeks?)\b/i, "no answer time is promised");
  for (const l of SITE_LANGS) {
    const html = section(renderSitePage("methodology", l), "corrections");
    assert.ok(html.includes(`href="mailto:${MISTAKE_TO}"`), `${l}: the same mailbox as the link`);
    assert.ok(html.includes(VERIFY[l]("mk_link")), `${l}: the link is named as the result names it`);
  }
});

test("every line on the page is translated into Romanian and Russian, and the old four-question method is gone", () => {
  const keys = [...new Set([...SRC.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]))];
  assert.ok(keys.length > 80, "the page was read");
  for (const l of ["ro", "ru"]) {
    const d = pageDict(l);
    const missing = keys.filter((k) => typeof d[k] !== "string" || !d[k].trim());
    assert.deepEqual(missing, [], `${l}: keys with no translation (they would show English)`);
    for (const k of keys.filter((x) => x.startsWith("mth_"))) {
      const en = new RegExp(`data-i18n="${k}">([^<]*)`).exec(SRC)[1].trim();
      assert.notEqual(d[k].trim(), en, `${l}: ${k} is still English`);
      // a word with a hyphen (s-o, n-a, чём-то) breaks at the hyphen on a phone unless it is kept whole
      const loose = d[k].replace(/<span class="nb">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "").match(/\p{L}+(?:-\p{L}+)+/gu);
      assert.equal(loose, null, `${l}: ${k} has a hyphenated word outside <span class="nb">: ${loose}`);
    }
  }
  for (const l of SITE_LANGS) {
    const html = renderSitePage("methodology", l);
    assert.doesNotMatch(html, /Four questions|four separate answers|Four separate answers|Patru întrebări|Patru răspunsuri|Четыре вопроса|Четыре отдельных/, `${l}: no four-question method`);
    for (const id of ["areas", "labels", "evidence", "limits", "corrections", "sources", "independence", "privacy-short"]) assert.ok(html.includes(`id="${id}"`), `${l}: #${id}`);
  }
});
