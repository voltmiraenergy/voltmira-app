// The results of the check on the page, rendered by the page's own code (app/_verify/results.js) for every assessment of a fuzz, in all three
// languages, on a small stand-in for the DOM. A render that throws, a sentence with a hole in it, a string that was never written (the page
// would show its key), or a claim the product must not make would otherwise reach a person's screen first.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { FORBIDDEN_CLAIMS } from "@voltmira/engine/evidence";
import { assessOffer } from "./assessOffer.js";
import { fuzzInputs } from "./assessFixtures.testutil.js";
import { VERIFY_RO } from "../app/_landing/i18n-verify-ro.mjs";
import { VERIFY_RU } from "../app/_landing/i18n-verify-ru.mjs";

// ---- a minimal DOM: enough for the elements the results code makes
class Text { constructor(t) { this.nodeType = 3; this.data = String(t); } get textContent() { return this.data; } }
class Elem {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.className = ""; this.hidden = false; this.listeners = {}; this.dataset = {}; this.parentNode = null; }
  get firstChild() { return this.children[0] || null; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  append(...items) { for (const i of items) this.appendChild(typeof i === "string" ? new Text(i) : i); }
  set textContent(v) { this.children = [new Text(v)]; }
  get textContent() { return this.children.map((c) => c.textContent).join(""); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  querySelectorAll() { return []; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  click() { for (const fn of this.listeners.click || []) fn({}); }
}
globalThis.document = { createElement: (t) => new Elem(t), body: new Elem("body") };
globalThis.window = { addEventListener() {}, print() {}, matchMedia: () => ({ matches: false }) };
Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async () => {} } }, configurable: true });
const { renderAssessment, groupState, stateOf } = await import("../app/_verify/results.js");
const { AREAS, areaOf } = await import("./offerVerdicts.js");

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const english = Object.fromEntries([...fs.readFileSync(root + "app/_landing/verify.html", "utf8").matchAll(/<span data-k="([^"]+)" data-i18n="vf_js_[^"]+">([\s\S]*?)<\/span>/g)].map((m) => [m[1], unescape(m[2])]));
const { fillWords } = await import("./plural.js");
const tFor = (lang) => {
  const T = lang === "en" ? english : Object.fromEntries(Object.keys(english).map((k) => [k, (lang === "ro" ? VERIFY_RO : VERIFY_RU)["vf_js_" + k]]).filter(([, v]) => v != null));
  return (k, p) => fillWords(T[k] != null ? T[k] : k, p, lang);
};

const walk = (node, fn) => { fn(node); for (const c of node.children || []) walk(c, fn); };
const texts = (n) => { const out = []; walk(n, (x) => { if (x.nodeType === 3) out.push(x.data); }); return out; };
const count = (n, cls) => { let k = 0; walk(n, (x) => { if (typeof x.className === "string" && x.className.split(" ").includes(cls)) k++; }); return k; };

test("every assessment of a fuzz renders in English, Romanian and Russian: no error, no hole, no bare key, no claim the product must not make", () => {
  const NOTICES = [{ sun: "ok" }, { sun: "not_found" }, { sun: "upstream" }, { sun: "no_address" }];
  for (const lang of ["en", "ro", "ru"]) {
    const t = tFor(lang);
    let n = -1;
    for (const input of fuzzInputs(777, 70)) {
      n++;
      const res = assessOffer({ ...input, today: "2026-11-05" });
      assert.equal(res.ok, true, `case ${n}`);
      const a = res.assessment;
      const host = new Elem("div");
      renderAssessment(host, a, NOTICES[n % NOTICES.length], { t, lang });
      assert.equal(host.hidden, false);
      const all = texts(host);
      for (const s of all) {
        assert.ok(!/\{\w+\}/.test(s), `${lang} case ${n}: an unfilled placeholder in "${s.slice(0, 90)}"`);
        assert.ok(!/NaN|undefined|\[object|Infinity/.test(s), `${lang} case ${n}: "${s.slice(0, 90)}"`);
        assert.ok(!/^[a-z]{2,3}_[a-z0-9_]+$/i.test(s.trim()), `${lang} case ${n}: a string that was never written shows its key "${s}"`);
      }
      const whole = all.join(" ");
      assert.ok(!FORBIDDEN_CLAIMS[lang].test(whole), `${lang} case ${n}: a claim the product must not make`);
      // nothing English is left in a page that is not English (the engine's names, units and values are all worded)
      if (lang !== "en") assert.ok(!/(the|and|year|years|weeks|days|stated|quantity|price|capacity|warranty|claimed|from the)/i.test(whole), `${lang} case ${n}: English left in "${(whole.match(/(the|and|year|years|weeks|days|stated|quantity|price|capacity|warranty|claimed)/i) || [""])[0]}"`);
      assert.equal(count(host, "rec"), a.records.length, `${lang} case ${n}: every finding is shown`);
      assert.equal(count(host, "rgrp"), AREAS.length, "one section per area");
      assert.equal(count(host, "qlist") > 0, true);
      // the questions list holds each question once
      let items = 0; walk(host, (x) => { if (x.tagName === "LI" && x.parentNode && x.parentNode.className === "qlist") items++; });
      assert.equal(items, a.questions.length);
    }
  }
});

test("a group is as bad as its worst finding, and gray only when everything in it is incomplete", () => {
  const rec = (status, outcome) => ({ status, outcome });
  assert.equal(groupState([]), "none");
  assert.equal(groupState([rec("incomplete", "attention")]), "incomplete", "an incomplete finding is gray whatever its outcome says");
  assert.equal(groupState([rec("incomplete", "attention"), rec("estimated", "ok")]), "ok");
  assert.equal(groupState([rec("estimated", "ok"), rec("validated", "attention")]), "attention");
  assert.equal(groupState([rec("estimated", "attention"), rec("estimated", "problem"), rec("validated", "ok")]), "problem");
  assert.equal(stateOf(rec("incomplete", "problem")), "incomplete");
  // every dimension of the assessment lands in one of the seven areas
  for (const dimension of ["document", "energy", "evidence", "financial", "outage", "price", "register", "technical"]) assert.ok(AREAS.includes(areaOf({ id: "x.new", dimension })), dimension);
});

test("Phase 5 results render in three languages: the possible roofs, the months, the mounting, measured hours, the money's tables, with and without the battery", async () => {
  const { rawGoodOffer, SUN } = await import("./assessFixtures.testutil.js");
  const range = { cases: [{ key: "south", angle: 35, aspects: [0], yieldPerKwp: 1290 }, { key: "east_west", angle: 35, aspects: [-90, 90], yieldPerKwp: 1080 }, { key: "flat", angle: 10, aspects: [0], yieldPerKwp: 1190 }] };
  const pv = Array.from({ length: 8760 }, (_, i) => (i % 24 >= 5 && i % 24 <= 16 ? 0.35 : 0));
  const use = Array.from({ length: 8760 }, (_, i) => (i % 24 >= 17 && i % 24 <= 21 ? 1.4 : 0.45));
  const offer = rawGoodOffer(); offer.mounting = "roof"; offer.stated.batteryPowerKw = { value: 5, source: { kind: "proposal", page: 1, label: "", quote: "5", check: "verified" }, confirmed: true };
  const cases = [
    { sun: { ...SUN, orientationGiven: false, angleGiven: false, aspectGiven: false, range, mounting: "roof", pvgisMounting: "free" }, use: { kwhYear: 7000 }, notices: { sun: "ok", range: "ok" } },
    { sun: { ...SUN, mounting: "roof_integrated", pvgisMounting: "building", pvHourlyPerKwp: pv, hourlyYear: { year: 2019, db: "PVGIS-SARAH3" } }, use: { hourly: use }, notices: { sun: "ok", hourly: "ok" } },
    { sun: { ...SUN, orientationGiven: false }, use: { hourly: use }, notices: { sun: "ok", range: "unavailable", hourly: "unavailable" } },
  ];
  for (const lang of ["en", "ro", "ru"]) {
    const t = tFor(lang);
    for (const [n, c] of cases.entries()) {
      const res = assessOffer({ offer, site: { market: "MD", operator: "premier" }, sun: c.sun, use: c.use, today: "2026-12-13" });
      assert.equal(res.ok, true, `case ${n}`);
      const host = new Elem("div");
      renderAssessment(host, res.assessment, c.notices, { t, lang });
      const all = texts(host);
      for (const s of all) {
        assert.ok(!/\{\w+\}/.test(s), `${lang} case ${n}: an unfilled placeholder in "${s.slice(0, 90)}"`);
        assert.ok(!/NaN|undefined|\[object|Infinity/.test(s), `${lang} case ${n}: "${s.slice(0, 90)}"`);
        assert.ok(!/^[a-z]{2,3}_[a-z0-9_]+$/i.test(s.trim()), `${lang} case ${n}: a string that was never written shows its key "${s}"`);
      }
      const whole = all.join(" ");
      assert.ok(!FORBIDDEN_CLAIMS[lang].test(whole), `${lang} case ${n}`);
      // whole English words only ("Banda" is Romanian)
      const EN = /\b(the|and|year|years|weeks|days|stated|quantity|price|capacity|warranty|claimed|roof|month|months|battery|without|with|payback|gross|upkeep|today)\b/i;
      // the tariff register's source names are data, in English, and pre-date Phase 5
      const worded = whole.replace(/[\w ]*published day and night rates/g, "");
      if (lang !== "en") assert.ok(!EN.test(worded), `${lang} case ${n}: English left in "${(worded.match(new RegExp(".{0,40}" + EN.source + ".{0,40}", "i")) || [""])[0]}"`);
      assert.equal(count(host, "mbars"), 1, `${lang} case ${n}: the months of production`);
      if (n === 0) assert.ok(whole.includes(t("fg_roof_east_west", { angle: "35" })), `${lang}: the east-west roof is in the table`);
      if (n === 1) {
        assert.ok(whole.includes(t("fg_measured")) && whole.includes(t("fg_sens_share_measured")), `${lang}: measured hours are said, and no share table is shown`);
        assert.ok(whole.includes(t("gr_meter_file")), `${lang}: the use is named as the meter's file, not as typed`);
        const claim = res.assessment.records.find((r) => r.id === "fin.claim");
        assert.ok(claim && claim.result && claim.result.valueRange, "the fixture promises a saving");
        assert.ok(whole.includes(t("fg_claim_measured")), `${lang}: one figure for the promised production with measured hours`);
      }
      // a range whose ends are the same is one figure ("22,900 to 22,900" reads as a mistake)
      const same = whole.match(/(\d[\d.,\u00a0\u202f ]*\d) (to|până la|до) (\d[\d.,\u00a0\u202f ]*\d)/g) || [];
      // ... and no range runs backwards ("320 to 240")
      const num = (x) => Number((lang === "en" ? x.replace(/,/g, "") : lang === "ro" ? x.replace(/\./g, "").replace(",", ".") : x.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")).trim());
      for (const x of same) {
        const [, a1, , b1] = /(\d[\d.,\u00a0\u202f ]*\d) (to|până la|до) (\d[\d.,\u00a0\u202f ]*\d)/.exec(x);
        assert.notEqual(a1.trim(), b1.trim(), `${lang} case ${n}: "${x}"`);
        if (Number.isFinite(num(a1)) && Number.isFinite(num(b1))) assert.ok(num(a1) <= num(b1), `${lang} case ${n}: a range that runs backwards "${x}"`);
      }
      if (n === 2) assert.ok(whole.includes(t("as_notice_range")) && whole.includes(t("as_notice_hourly")), `${lang}: what could not be had is said`);
    }
  }
});

test("the battery's value is said smallest to largest, whichever scenario gives which", async () => {
  const { sentenceOf } = await import("../app/_verify/facts.js");
  // the cautious case leaves more surplus to store, so the battery can be worth more there (seen on the demo offer with twelve months of use)
  const rec = { id: "fin.battery", code: "battery_added_unpriced", result: { addedValuePerYear: { worst: 320, central: 290, best: 240 }, energy: { central: { onSiteExtraKwh: 2372, lossKwh: 264 } }, unit: "MDL" } };
  for (const lang of ["en", "ro", "ru"]) {
    const s = sentenceOf(rec, { t: tFor(lang), lang });
    assert.ok(s.indexOf("240") >= 0 && s.indexOf("240") < s.indexOf("320"), `${lang}: "${s}"`);
  }
});

test("the comparison renders in three languages: per kWp and per kWh, the seven labels, what each offer does not show, never a key or a hole", async () => {
  const { rawGoodOffer, SUN, F } = await import("./assessFixtures.testutil.js");
  const { normalizeOffer } = await import("./offerModel.js");
  const store = new Map();
  globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  const { renderCompare, addToCompare, clearCompare } = await import("../app/_verify/compare.js");
  const a = rawGoodOffer(); a.scope.earthing = { status: "not_stated", source: {} };
  const b = rawGoodOffer(); b.stated.priceTotal = F(90000);
  const entry = (raw, label, sun) => ({ assessment: assessOffer({ offer: raw, site: { market: "MD", operator: "premier" }, sun, use: { kwhYear: 7000 }, today: "2026-12-13" }).assessment, offer: normalizeOffer(raw), label });
  clearCompare();
  for (const e of [entry(b, "B", SUN), entry(a, "A", SUN), entry(a, "C", null)]) assert.equal(addToCompare(e).ok, true);
  for (const lang of ["en", "ro", "ru"]) {
    const t = tFor(lang);
    const host = new Elem("div");
    assert.equal(renderCompare(host, { t, lang }), 3);
    const all = texts(host);
    for (const s of all) {
      assert.ok(!/\{\w+\}|NaN|undefined|\[object|Infinity/.test(s), `${lang}: "${s.slice(0, 80)}"`);
      assert.ok(!/^[a-z]{2,4}_[a-z0-9_]+$/i.test(s.trim()), `${lang}: a key shown "${s}"`);
    }
    const whole = all.join(" | ");
    assert.ok(whole.includes(t("cp_r_perkwh")) && whole.includes(t("ar_technical")) && whole.includes(t("cp_r_missing")), lang);
    assert.ok(whole.includes(t("sc_earthing")), `${lang}: offer A's missing earthing is named`);
    assert.ok(whole.includes(t("as_st_incomplete")), `${lang}: offer C has no production figure, so its price per kWh is "not enough data"`);
    // the columns stay in the order added: B, A, C
    const heads = []; walk(host, (x) => { if (x.className === "cp-name") heads.push(x.textContent); });
    assert.deepEqual(heads, ["B", "A", "C"]);
  }
  clearCompare();
});
