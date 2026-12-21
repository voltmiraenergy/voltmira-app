// The /verify page in three languages. A page like this fails quietly (an English sentence in a Romanian page, a heading that shows its
// own key, a claim the product must never make), so each of those is a test: every string is worded, every string the scripts ask for
// is in the page, the design's rules hold, the page makes no claim of certification or anonymity, and it tells the truth about where
// the text goes. The page's behaviour in a browser is tested separately (scratchpad/s2/verify_flow.mjs, run against the dev server).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderVerify, verifyDict, verifyCsp, TOOL_LANGS, VERIFY_PATH } from "./toolPage.js";
import { CATEGORIES, TOPOLOGIES, SCOPE_ITEMS, SCOPE_STATUS, SHEET_KEYS, SHEET_KINDS, DOC_ROLES, DOC_KINDS } from "./offerModel.js";
import { TYPES } from "./redact.js";
import { READER_STATUS } from "./readerStatus.js";
import { STATUSES, GRADES } from "@voltmira/engine/evidence";
import { LEVELS } from "./confidence.js";
import { OPERATORS } from "./tariffRegister.js";
import { wordingKeys } from "./assessCodes.js";
import { AREAS, LABELS, LABEL_RULES, COMPLETENESS_STATES } from "./offerVerdicts.js";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(root + p, "utf8").replace(/\r\n?/g, "\n");
const markup = read("app/_landing/verify.html");
const scripts = fs.readdirSync(root + "app/_verify").filter((f) => f.endsWith(".js")).map((f) => [f, read("app/_verify/" + f)]);
const plain = (s) => String(s).replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

// every [data-i18n] key with its English text (the markup is the English page)
const keys = new Set();
for (const m of markup.matchAll(/\sdata-i18n(?:-ph|-aria)?="([^"]+)"/g)) keys.add(m[1]);
const english = {};
for (const m of markup.matchAll(/<(\w+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)) english[m[2]] = plain(m[3]);
// the strings the scripts read: <span data-k="short" data-i18n="vf_js_short"> in #jsStrings
const jsKeys = new Set([...markup.matchAll(/data-k="([^"]+)"/g)].map((m) => m[1]));

test("the page is keyed, and every key is worded in Romanian and Russian", () => {
  assert.ok(keys.size > 150, "the page really is keyed (" + keys.size + ")");
  for (const lang of ["ro", "ru"]) {
    const d = verifyDict(lang);
    assert.deepEqual([...keys].filter((k) => !d[k]), [], `${lang}: keys with no translation`);
    // the page's title and description are filled into the head by lib/toolPage.js, not into an element
    assert.deepEqual(Object.keys(d).filter((k) => !keys.has(k) && !["meta_title", "meta_desc"].includes(k)), [], `${lang}: translations the page never uses`);
    assert.ok(d.meta_title && d.meta_desc, `${lang}: title and description`);
  }
});

test("no translation leaves English behind", () => {
  // strings that are the same in every language: product and format names, units, and strings made only of placeholders ("{doc}: {text}")
  const SAME = /^(?:(?:[\W\d_]|\{[a-z]+\})*|VoltMira|JSON|CSV|PDF|\.xlsx|Excel|kWp|kWh|kW)$/i;
  // the same word or symbol in that language: names, units, loan words
  const SAME_KEYS = {
    ro: new Set(["vf_js_mk_email", "vf_js_ts_iss_ped", "vf_js_ts_iss_premier", "vf_js_ts_iss_feenord", "vf_js_ln_model", "vf_ck_md", "vf_ck_f_noct", "vf_js_ds_noctC", "vf_js_as_conf_moderate", "vf_js_sn_central", "vf_js_fg_total", "vf_js_fg_unit_v", "vf_js_fg_unit_a", "vf_js_op_premier", "vf_js_op_rednord", "vf_js_in_module_noct", "vf_js_un_pct_k", "vf_js_un_c", "vf_js_un_v", "vf_js_un_a", "vf_js_un_w", "vf_js_un_kwp", "vf_js_un_kw", "vf_js_un_kwh", "vf_js_un_w_m2"]),
    ru: new Set(["vf_ck_f_noct", "vf_js_ds_noctC", "vf_js_op_premier", "vf_js_op_rednord", "vf_js_ts_iss_ped", "vf_js_ts_iss_premier", "vf_js_ts_iss_feenord", "vf_js_in_module_noct", "vf_js_un_pct_k", "vf_js_un_c"]),
  };
  for (const lang of ["ro", "ru"]) {
    const d = verifyDict(lang);
    const stale = Object.entries(english).filter(([k, en]) => d[k] && plain(d[k]) === en && !SAME.test(en) && !SAME_KEYS[lang].has(k)).map(([k]) => k);
    assert.deepEqual(stale, [], `${lang}: strings still in English`);
  }
  const ro = renderVerify("ro"), ru = renderVerify("ru");
  assert.match(/<title>([\s\S]*?)<\/title>/.exec(ro)[1], /ofert/i);
  assert.match(/<title>([\s\S]*?)<\/title>/.exec(ru)[1], /предложен/i);
  assert.ok(!/Check what was read/.test(plain(ro)) && !/Check what was read/.test(plain(ru)));
});

test("every string the scripts ask for is in the page", () => {
  const used = new Set();
  for (const [, src] of scripts) for (const m of src.matchAll(/\bt\("([a-z_0-9]+)"(?!\s*\+)/g)) used.add(m[1]);
  for (const [, src] of scripts) for (const m of src.matchAll(/section\(ui\.form, "([a-z_0-9]+)"/g)) used.add(m[1]);
  assert.ok(used.size > 60, "the scripts really use strings (" + used.size + ")");
  assert.deepEqual([...used].filter((k) => !jsKeys.has(k)), [], "strings the scripts ask for that the page does not carry");

  // families asked for by name plus a value: every value the code can produce needs its string
  const codes = (files, re) => [...new Set(files.flatMap((f) => [...read(f).matchAll(re)].map((m) => m[1])))];
  const readerCodes = codes(["lib/docLimits.js", "lib/sheetRows.js", "lib/csvRead.js", "lib/readerWorker.js", "app/_verify/read.js"], /code: ?"([a-z_]+)"/g);
  // what the route answers with: its own errors, and the readers' refusals (ok: false), never their flags
  const routeCodes = [...codes(["lib/offerRoute.js"], /(?:code|error): ?"([a-z_]+)"/g), ...codes(["lib/offerReader.js", "lib/datasheetReader.js"], /ok: false, code: ?"([a-z_]+)"/g)];
  // what a reading is flagged with: by a reader, or by putting several documents together
  const flagCodes = [...codes(["lib/offerReader.js", "lib/datasheetReader.js"], /flag\("([a-z_]+)"/g), ...codes(["lib/offerReader.js", "lib/datasheetReader.js", "lib/docMerge.js"], /flags\.push\(\{ code: ?"([a-z_]+)"/g)].filter((c) => c !== "line_math");
  const families = {
    er_: [...readerCodes, "unreadable"],
    ro_: [...routeCodes.filter((c) => !["unreadable_pdf"].includes(c)), "network", "failed"],
    mk_: TYPES,
    pv_kind_: DOC_KINDS,
    // several documents: what each can be, the kinds of equipment and the values a datasheet gives, what step 3 can fill in
    role_: DOC_ROLES, dk_: SHEET_KINDS, ds_: SHEET_KINDS.flatMap((k) => Object.keys(SHEET_KEYS[k])), ck_filled_: ["place", "layout", "module", "inverter"],
    ck_: ["verified", "quote_only", "unverified", "scan", "user"],
    fl_: flagCodes,
    cat_: CATEGORIES,
    sc_: SCOPE_ITEMS,
    ss_: SCOPE_STATUS,
    tp_: TOPOLOGIES,
    // the assessment's own chrome
    ss_: [...SCOPE_STATUS, ...STATUSES], stm_: STATUSES, gr_: GRADES, sn_: ["worst", "central", "best"], as_st_: ["ok", "attention", "problem", "incomplete", "none"],
    ar_: AREAS, arl_: AREAS, lb_: LABELS, lbx_: LABEL_RULES.map((r) => r.rule), lbr_: [...LABEL_RULES.map((r) => r.rule), "conflicting_values"], cm_: COMPLETENESS_STATES, as_conf_: LEVELS, as_er_: ["rate", "too_large", "bad_request", "unavailable", "internal", "network"],
    op_: OPERATORS, tg_: ["warranty_panel", "warranty_inverter", "warranty_battery", "validity", "payment", "payment_off"],
  };
  for (const [prefix, values] of Object.entries(families)) {
    assert.ok(values.length > 0, prefix + " has values");
    const missing = [...new Set(values)].filter((v) => !jsKeys.has(prefix + v)).map((v) => prefix + v);
    assert.deepEqual(missing, [], `${prefix}: values with no string`);
  }
  // and the families really are the ones the scripts use
  for (const p of Object.keys(families)) assert.ok(scripts.some(([, s]) => s.includes(`"${p}"`)), `${p} is used by a script`);
  // the strings the scripts choose between in one call (t(cond ? "a" : "b")), which the search above does not see
  for (const k of ["pv_consent_img", "pv_consent_text", "pv_go_one", "pv_go_n", "pv_reading", "pv_reading_n", "kc_conflict", "kc_missing", "kc_read_doc", "kc_read_doc_file", "bo_draw", "bo_draw_done", "vat_yes", "vat_no", "vat_unknown"]) assert.ok(jsKeys.has(k), k);
  // the notices the results code names in full
  for (const k of ["as_notice_not_found", "as_notice_upstream", "as_notice_no_address"]) assert.ok(jsKeys.has(k), k);
});

test("every wording the assessment can need (a finding, a note, a question, a missing item, an input, a unit, a rule) is on the page", () => {
  const need = wordingKeys();
  assert.ok(need.length > 250, "the assessment really is worded (" + need.length + ")");
  assert.deepEqual(need.filter((k) => !jsKeys.has(k)), [], "wording the page lacks");
  for (const lang of ["ro", "ru"]) {
    const d = verifyDict(lang);
    assert.deepEqual(need.filter((k) => !d["vf_js_" + k]), [], `${lang}: wording with no translation`);
  }
});

test("every element the page's scripts look for exists in the markup", () => {
  const ids = new Set([...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const wanted = new Set();
  for (const [, src] of scripts) for (const m of src.matchAll(/\$\("#([A-Za-z0-9_-]+)"\)/g)) wanted.add(m[1]);
  assert.ok(wanted.size > 25, "the scripts look for elements (" + wanted.size + ")");
  assert.deepEqual([...wanted].filter((i) => !ids.has(i)), [], "ids the scripts look for that the markup lacks");
  // ids are unique
  const all = [...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(all.filter((x, i) => all.indexOf(x) !== i), [], "duplicate ids");
});

test("the design's rules hold in every language: no check marks, status dots, em dashes, middle dots, approximations or arrows", () => {
  const texts = [["en", Object.values(english)], ["ro", Object.values(verifyDict("ro")).map(plain)], ["ru", Object.values(verifyDict("ru")).map(plain)]];
  for (const [lang, list] of texts) {
    for (const s of list) {
      assert.ok(!/[✓✔✅✗✘●○•≈→←↗➜⟶—]/.test(s), `${lang}: a banned glyph in "${s.slice(0, 60)}"`);
      // the middle dot is only the unit kWh in Russian (кВт·ч)
      assert.ok(!/·/.test(s.replace(/кВт·ч/g, "")), `${lang}: a middle dot in "${s.slice(0, 60)}"`);
    }
  }
  const css = read("public/verify/verify.css");
  assert.ok(!/content:\s*["'][^"']*[✓✔●•—·]/.test(css), "no marks drawn with CSS content");
  assert.ok(!/cyan|#0ff\b|#00ffff/i.test(css), "no cyan");
});

test("the page never claims certification, approval, safety, a guarantee or anonymity", () => {
  const BANNED = {
    en: /\b(certified|certification|certify|guaranteed|approved|compliant|compliance|safe|safely|anonymi[sz]ed|validated on real)\b/i,
    ro: /(?<![\p{L}])(certificat|certificată|certificare|garantat|garantată|aprobat|aprobată|omologat|omologată|anonimizat|anonimizată|în siguranță)(?![\p{L}])/iu,
    ru: /(?<![\p{L}])(сертифицирован\p{L}*|сертификаци\p{L}*|гарантирован\p{L}*|одобрен\p{L}*|утверждён\p{L}*|безопасн\p{L}*|анонимизирован\p{L}*)(?![\p{L}])/iu,
  };
  const per = { en: Object.values(english), ro: Object.values(verifyDict("ro")).map(plain), ru: Object.values(verifyDict("ru")).map(plain) };
  for (const [lang, list] of Object.entries(per)) for (const s of list) assert.ok(!BANNED[lang].test(s), `${lang}: a claim the product must not make in "${s.slice(0, 80)}"`);
});

test("the page says exactly where the text goes, in every language", () => {
  for (const lang of TOOL_LANGS) {
    const text = plain(renderVerify(lang).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<span data-k[\s\S]*?<\/span>/g, ""));
    assert.match(text, /Anthropic/, `${lang}: the chain names Anthropic`);
    assert.match(text, /VoltMira/, `${lang}: and VoltMira`);
  }
  // the consent box and the notice that the reading is unproven are present in the markup of each language
  for (const lang of ["ro", "ru"]) {
    const d = verifyDict(lang);
    assert.match(plain(d.vf_pv_consent), /./);
    assert.ok(d.vf_rv_exp && d.vf_pv_send_2, `${lang}: the privacy sentences exist`);
  }
  assert.match(english.vf_pv_consent, /personal details can remain|personal data can remain|may remain|can remain/i, "the consent says personal details may remain");
  assert.match(english.vf_pv_consent, /checked/i, "and that the person checked the preview");
});

test("the reader is called unproven until a real-document evaluation says otherwise", () => {
  const report = fs.existsSync(root + "docs/features/offer-reading-eval.md") ? read("docs/features/offer-reading-eval.md") : "";
  const passed = /^Gate: PASSED\b/m.test(report);
  assert.equal(READER_STATUS.validated, passed, "validated is true only when the evaluation report says Gate: PASSED");
  const claim = /^Accuracy claim gate: PASSED\b/m.test(report);
  assert.equal(READER_STATUS.accuracyClaim, claim, "an accuracy claim is allowed only when the report says Accuracy claim gate: PASSED");
  assert.ok(!READER_STATUS.accuracyClaim || READER_STATUS.validated, "and never without the pilot gate");
  assert.match(english.vf_rv_exp, /not been tested on real proposals/i);
  for (const lang of ["ro", "ru"]) assert.ok(verifyDict(lang).vf_rv_exp, `${lang}: the notice is worded`);
});

test("each language is rendered in its own page with its own address and the tool policy", () => {
  for (const lang of TOOL_LANGS) {
    const html = renderVerify(lang);
    assert.match(html, new RegExp(`<html[^>]*\\slang="${lang}"`));
    assert.ok(html.includes(`<link rel="canonical" href="https://voltmira.com${VERIFY_PATH[lang]}"`), `${lang}: canonical`);
    for (const other of TOOL_LANGS) assert.ok(html.includes(`hreflang="${other}" href="https://voltmira.com${VERIFY_PATH[other]}"`), `${lang}: alternate ${other}`);
    // in search since 2026-12-06 (it was kept out while it was new): no robots tag at all, and the page names its link card and what it is
    assert.ok(!/<meta name="robots"/.test(html), `${lang}: indexable`);
    assert.ok(html.includes(`<meta property="og:image" content="https://voltmira.com/landing/v17/og/verify-${lang}.jpg">`), `${lang}: its own link card`);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    assert.equal(ld.length, 1, `${lang}: one structured data block`);
    const types = ld[0]["@graph"].map((n) => n["@type"]);
    for (const t of ["Organization", "Person", "WebPage", "WebApplication", "BreadcrumbList"]) assert.ok(types.includes(t), `${lang}: ${t} in the structured data`);
    assert.equal(ld[0]["@graph"].find((n) => n["@type"] === "Person").name, "Bogdan Toctarov", `${lang}: the founder is named`);
    assert.match(html, /<meta name="referrer" content="no-referrer">/, `${lang}: sends no referrer (the global header policy would otherwise decide)`);
    assert.ok(!/\{\{|__HOME__|__VERIFY_|__CUR_|__P_|__SELF_|<!--FONT_PRELOAD-->|<!--JSSTRINGS-->|<!--INCLUDE|<!--SAMPLE_LABEL-->|<!--SAMPLE_VERDICT-->|<!--\/?MY_O/.test(html), `${lang}: nothing left to fill in`);
    // with the My VoltMira button in the top bar, shown everywhere since 2026-12-21
    assert.match(html, /<header class="nav has-me" id="siteNav">/, `${lang}: wears the site's navigation`);
    // since the redesign of 2026-12-22 the first screen shows the engine's answer for the invented offer, not a label
    assert.match(html, /<div class="vx-v" role="figure"/, `${lang}: shows the example verdict`);
    // the one inline block allowed is structured data (type application/ld+json): data the browser never runs
    assert.ok(!/<script(?![^>]*\ssrc=)(?![^>]*type="application\/ld\+json")[^>]*>/i.test(html), `${lang}: no inline script`);
    assert.ok(!/\son[a-z]+\s*=/i.test(html), `${lang}: no inline event handler`);
    assert.match(html, /<script[^>]*\ssrc="\/verify\/vendor\/verify\.js"/, `${lang}: loads the page script from this site`);
    // nothing the page LOADS comes from outside this site (scripts, styles, images, fonts, frames)
    const loaded = [...html.matchAll(/<(?!a\b)[a-z]+\b[^>]*\s(?:src|srcset|href)="(https?:\/\/[^"]+)"/gi)].map((m) => m[1]).filter((u) => !u.startsWith("https://voltmira.com"));
    assert.deepEqual(loaded, [], `${lang}: nothing loaded from outside this site`);
    // the only links out are VoltMira's own contact channels in the shared footer, opened with no opener (and the page sends no referrer)
    const out = [...html.matchAll(/<a\b[^>]*\shref="(https?:\/\/[^"]+)"[^>]*>/gi)].filter((m) => !m[1].startsWith("https://voltmira.com"));
    assert.deepEqual(out.map((m) => new URL(m[1]).host).filter((h) => !["wa.me", "instagram.com"].includes(h)), [], `${lang}: links out only to VoltMira's own channels`);
    for (const m of out) assert.match(m[0], /rel="noopener"/, `${lang}: ${m[1]} opens with no opener`);
    const csp = verifyCsp(html);
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, /script-src 'self'(?! 'unsafe)/);
    assert.match(csp, /worker-src 'self'/);
    assert.match(csp, /connect-src 'self'/);
    assert.ok(!/unsafe-eval|unsafe-hashes|sha256-/.test(csp), `${lang}: no eval and no inline script to allow`);
  }
});

test("the privacy page describes proposal reading in the same terms as the page, and claims no anonymity", () => {
  const privacy = read("app/(legal)/privacy/page.jsx");
  const para = /<b>Proposal reading<\/b>([\s\S]*?)<\/li>/.exec(privacy);
  assert.ok(para, "there is a Proposal reading paragraph");
  const text = plain(para[1]);
  for (const must of [/never leaves your\s+device/, /exact text that would be sent/, /personal details can remain/, /Anthropic/, /does not store the text/, /not yet been tested on real proposals/])
    assert.match(text, must);
  assert.ok(!/anonym/i.test(text), "no claim of anonymity");
});


test("the redesign (2026-12-22): the example verdict is the engine's real answer, the page speaks of a verdict, and every animation is VoltMira's own", async () => {
  const { sampleVerdictHtml } = await import("./sampleLabel.js");
  const { wordsFor } = await import("./verifyWords.js");
  const { headlineOf } = await import("./offerHeadline.js");
  const sample = JSON.parse(fs.readFileSync(new URL("../app/_landing/sample-assessment.json", import.meta.url), "utf8")).assessment;
  for (const lang of TOOL_LANGS) {
    const html = sampleVerdictHtml(lang);
    const t = wordsFor(lang);
    const text = plain(html);
    const h = headlineOf(sample);
    assert.ok(text.includes(plain(t(h.code, { problems: String(h.problems), questions: String(h.questions) }))), `${lang}: the example's sentence is the engine's headline`);
    assert.ok(text.includes(t("vx_peek_ex")), `${lang}: says the offer is invented`);
    assert.ok(!/\{\w+\}|\bar_|\blb_|\bvx_/.test(text), `${lang}: no bare key or placeholder`);
    assert.match(html, /<div class="ev-bar" aria-hidden="true">(<i class="ev-[a-z]+ w\d+"><\/i>)+<\/div>/, `${lang}: the bar of what it rests on`);
    const page = plain(renderVerify(lang).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<div id="jsStrings"[\s\S]*?<\/div>\s*<script/, "<script"));
    // what people read speaks of the verdict: the step bar and the last button
    const d = lang === "en" ? english : verifyDict(lang);
    assert.ok(!/label|etichet|этикет/i.test(plain(d.vf_s6) + plain(d.vf_ck_go) + plain(d.vf_lead) + plain(d.vf_h1)), `${lang}: no label in the first screen, the step bar or the last button`);
    assert.ok(page.includes(plain(d.vf_how_h)) && page.includes(plain(d.vf_faq_h)) && page.includes(plain(d.vf_md_h)), `${lang}: the sections under the check`);
  }
  const html = fs.readFileSync(new URL("../app/_landing/verify.html", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../public/verify/verify.css", import.meta.url), "utf8");
  // the four movements, each copied from the site's own: the sun path (v7), the roof outline (v10), the document scan (v13)
  const own = (file, name) => { const src = fs.readFileSync(new URL("../public/" + file, import.meta.url), "utf8"); const re = new RegExp("@keyframes " + name + "\\{[^}]*\\}[^@]*?\\}"); return (re.exec(src) || [""])[0].replace(/\s+/g, ""); };
  for (const [file, name] of [["landing/v7/landing.css", "arc"], ["landing/v7/landing.css", "fadein"], ["landing/v13/night.css", "xrScan"], ["landing/v10/landing-v10.css", "xdraw"], ["landing/v10/landing-v10.css", "xplace"]]) {
    const mine = (new RegExp("@keyframes " + name + "\\{[^}]*\\}[^@]*?\\}").exec(css) || [""])[0].replace(/\s+/g, "");
    assert.ok(mine && mine === own(file, name), `the ${name} movement is VoltMira's own, from ${file}`);
  }
  assert.ok(/prefers-reduced-motion:reduce\)\{\.vx-sun/.test(css) && /prefers-reduced-motion:reduce\)\{\.xr-doc::after/.test(css) && /prefers-reduced-motion:reduce\)\{\.ck-roof/.test(css), "each movement stands still under reduced motion");
  const main = fs.readFileSync(new URL("../app/_verify/main.js", import.meta.url), "utf8");
  assert.match(main, /\$\("#pvReadingR"\)\.appendChild\(busy\)/, "the logo loader stands beside the scanned page while the documents are read");
  // the roof under the address is said to be an example, and every photograph is one the credits page names
  assert.match(html, /data-i18n="vf_roof_cap">[^<]*not your roof/);
  const credits = fs.readFileSync(new URL("../app/(legal)/credits/page.jsx", import.meta.url), "utf8");
  for (const [img, who] of [["verify/photo/house-", "Robert So"], ["landing/v11/photo/orhei-", "Diego Delso"], ["landing/v8/photo/door-roof-", "Kindel Media"], ["landing/v15/photo/bldg-", "Solar building"], ["landing/v15/photo/solar-", "solar-panels-GYLEJICBQT"], ["landing/v15/photo/field-", "solar-panels-VZK8YEAJDO"]]) {
    assert.ok(html.includes("/" + img), `the page shows ${img}`);
    const i = credits.indexOf(who);
    assert.ok(i > -1 && /offer check page/.test(credits.slice(i, i + 700)), `the credits page names ${who} for the offer check page`);
  }
});
