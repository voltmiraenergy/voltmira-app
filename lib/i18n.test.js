import { test } from "node:test";
import assert from "node:assert/strict";
import { t, normLang, LANGS, LANG_NAMES, TABLE } from "./i18n.js";

// Ukrainian was removed from the whole site on 2026-12-06 (the user): offered nowhere, and a workspace that still has it saved reads English
test("Ukrainian is no longer a language of the app: a saved \"uk\" reads English", () => {
  assert.deepEqual(LANGS, ["en", "ro", "ru"]);
  assert.equal(normLang("uk"), "en");
  assert.equal(LANG_NAMES.uk, undefined);
  assert.equal(t("nav_dashboard", "uk"), t("nav_dashboard", "en"));
  assert.equal(t("lead_visit_title", "uk", { name: "Ion" }), t("lead_visit_title", "en", { name: "Ion" }));
});

test("every string that has Russian also has Ukrainian, with the same placeholders", () => {
  const ph = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join("|");
  const bad = [];
  for (const [k, row] of Object.entries(TABLE)) {
    if (row.ru == null) continue;
    if (row.uk == null) { bad.push(k + ": missing"); continue; }
    if (ph(row.uk) !== ph(row.ru)) bad.push(k + ": placeholders differ");
    // letters Ukrainian does not have: a Russian word slipped in
    if (/[ыэъёЫЭЪЁ]/.test(row.uk)) bad.push(k + ": Russian letter");
    if (/\u2014/.test(row.uk)) bad.push(k + ": em dash");
  }
  assert.deepEqual(bad, []);
});
