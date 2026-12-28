// lib/guideWords.test.js — the in-app guide (app/(app)/guide/page.jsx) says what the app does and names its real buttons.
// It went stale once: it said the catalogue was hidden long after it was back, and sent people to a "Generate proposal"
// button that no longer exists.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bySwitch } from "./guideSwitch.js";
import { t } from "./i18n.js";
import { ovt } from "./offerVersionText.js";
import { st } from "../app/(app)/projects/[id]/steps/text.js";
import { qft } from "./quoteFastText.js";
import { lct } from "./contactText.js";

const src = readFileSync(new URL("../app/(app)/guide/page.jsx", import.meta.url), "utf8");
const LANGS = ["en", "ro", "ru"];
const chapter = (l) => { const from = src.search(new RegExp("\\n {2}" + l + ": `")); return src.slice(from, src.indexOf("\n`", from + 8)); };

test("the guide's switches leave no mark behind, and each side says something", () => {
  for (const l of [...LANGS, "uk"]) {
    const h = chapter(l);
    assert.ok(h.length > 5000, l + " chapter found");
    const on = bySwitch(h, { catalog: true, page: true }), off = bySwitch(h, { catalog: false, page: false });
    for (const x of [on, off]) assert.ok(!x.includes("<!--"), l + ": a mark is left");
    assert.notEqual(on, off);
    if (!LANGS.includes(l)) continue; // the app no longer speaks Ukrainian: t() answers in English
    assert.ok(on.includes(t("cat_load_starter", l)), l + ": the catalogue as it is when on");
    assert.ok(!off.includes(t("cat_load_starter", l)), l + ": no catalogue button while it is off");
    assert.ok(on.includes(`<b>${t("st_tab_estimate", l)}</b>`), l + ": the estimate page by its name in Settings");
    assert.ok(!off.includes(`<b>${t("st_tab_estimate", l)}</b>`), l + ": no estimate page while it is off");
  }
});

test("the guide names the buttons and where a contact stands as the app writes them", () => {
  for (const l of LANGS) {
    const h = chapter(l);
    for (const [what, name] of [["send", st("send", l)], ["new version", ovt("upd_btn", l)], ["create a quote", t("lead_make_quote", l)]]) {
      assert.ok(h.includes(`<b>${name}</b>`), `${l}: "${name}" (${what})`);
    }
    for (const k of ["tag_new", "tag_done", "tag_offer", "tag_archived"]) assert.ok(h.includes(`<div class="k">${lct(k, l)}</div>`), `${l}: "${lct(k, l)}" (${k})`);
  }
});

test("no text promises the contact score, taken out on 2026-12-20", () => {
  for (const l of [...LANGS, "uk"]) {
    for (const s of [t("st_tab_estimate_h", l), qft("tab_h", l), qft("page_p", l)]) assert.doesNotMatch(s, /scor|оценк|оцінк/i, l);
    assert.doesNotMatch(chapter(l), /\bscor(e|ul)?\b/i, l);
  }
});
