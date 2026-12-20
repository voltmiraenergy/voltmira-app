// lib/preparingTab.test.js: the screen a tab shows while the offer preview or a PDF is made.
import { test } from "node:test";
import assert from "node:assert/strict";
import { preparingMarkup, showPreparing, PREPARING_CSS } from "./preparingTab.js";
import { ovt } from "./offerVersionText.js";
import { t } from "./i18n.js";

test("the screen says what is being made, escapes its words, and is a status for screen readers", () => {
  const html = preparingMarkup({ title: "Se pregătește previzualizarea...", note: "<b>x</b> & \"y\"" });
  assert.match(html, /role="status"/);
  assert.match(html, /<p class="pt-t">Se pregătește previzualizarea\.\.\.<\/p>/);
  assert.ok(html.includes("&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;") && !html.includes("<b>x</b>"));
  assert.equal((html.match(/pathLength="1"/g) || []).length, 3, "the logo's three strokes write themselves");
  assert.match(html, /class="pt-sheet" aria-hidden="true"/, "the sheet is a picture, hidden from screen readers");
  assert.ok(!preparingMarkup({ title: "a" }).includes("pt-n"), "no note, no empty line");
});

test("nothing moves under reduced motion, and the screen keeps the house rules", () => {
  assert.match(PREPARING_CSS, /@media \(prefers-reduced-motion: reduce\)\{[\s\S]*animation:none!important/);
  for (const s of [PREPARING_CSS, preparingMarkup({ title: "t", note: "n" })]) {
    assert.ok(!/[✓✔—·]/.test(s), "no check marks, em dashes or middle dots");
    assert.ok(!/text-transform:\s*uppercase/.test(s), "no uppercase labels");
    assert.ok(!/<script/i.test(s), "no script in the tab");
  }
});

test("its words exist in every language the editor speaks", () => {
  for (const lang of ["ro", "en", "ru"]) {
    for (const s of [ovt("preparing", lang), ovt("preparing_note", lang), t("pdf_preparing", lang), t("pdf_preparing_note", lang)]) {
      assert.ok(typeof s === "string" && s.length > 8 && !/^(preparing|pdf_)/.test(s), `${lang}: ${s}`);
    }
  }
});

test("it writes into the tab, and a missing, closed or foreign tab changes nothing and throws nothing", () => {
  const made = [];
  const el = (tag) => ({ tag, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, textContent: "" });
  const doc = {
    title: "", documentElement: { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } },
    head: { appendChild: (x) => made.push(x) }, body: { innerHTML: "" },
    createElement: el,
  };
  showPreparing({ document: doc }, { title: "Готовим PDF, одну секунду.", note: "n", lang: "ru" });
  assert.equal(doc.title, "VoltMira");
  assert.equal(doc.documentElement.attrs.lang, "ru");
  assert.deepEqual(made.map((x) => x.tag), ["meta", "style"]);
  assert.equal(made[0].attrs.content, "width=device-width, initial-scale=1", "a phone draws it at its own width");
  assert.ok(doc.body.innerHTML.includes("Готовим PDF, одну секунду."));
  assert.doesNotThrow(() => showPreparing(null, { title: "x" }));
  assert.doesNotThrow(() => showPreparing({ get document() { throw new Error("cross-origin"); } }, { title: "x" }));
});
