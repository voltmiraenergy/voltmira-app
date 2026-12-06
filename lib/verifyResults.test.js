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
const { renderAssessment, GROUPS, groupState, stateOf } = await import("../app/_verify/results.js");

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const english = Object.fromEntries([...fs.readFileSync(root + "app/_landing/verify.html", "utf8").matchAll(/<span data-k="([^"]+)" data-i18n="vf_js_[^"]+">([\s\S]*?)<\/span>/g)].map((m) => [m[1], unescape(m[2])]));
const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (_, k) => (p && p[k] != null ? p[k] : `{${k}}`));
const tFor = (lang) => {
  const T = lang === "en" ? english : Object.fromEntries(Object.keys(english).map((k) => [k, (lang === "ro" ? VERIFY_RO : VERIFY_RU)["vf_js_" + k]]).filter(([, v]) => v != null));
  return (k, p) => fill(T[k] != null ? T[k] : k, p);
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
      assert.equal(count(host, "rgrp"), GROUPS.length);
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
  assert.deepEqual(GROUPS.flatMap((g) => g.dims).sort(), ["document", "energy", "evidence", "financial", "outage", "price", "register", "technical"], "every dimension of the assessment is shown somewhere");
});
