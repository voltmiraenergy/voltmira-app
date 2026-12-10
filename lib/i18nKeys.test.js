// lib/i18nKeys.test.js: no key is written twice in one language of a current dictionary (Batch 14, 2026-12-07). In a JavaScript object the
// later of two equal keys wins without a word, so a new page's key that happens to repeat an older page's name changes one of the two pages'
// text, in some languages only (this happened to the site map's heading, which took the sun page's "De unde vin cifrele" in ro and ru).
// The v6 to v9 dictionaries are older designs kept on disk; v6 overrides a few of its own lines on purpose and is not checked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILES = ["i18n-v10.mjs", "i18n-v11.mjs", "i18n-v12.mjs", "i18n-v16.mjs", "i18n-v17.mjs", "i18n-verify.mjs", "i18n-verify-ro.mjs", "i18n-verify-ru.mjs"];

test("each language of the current dictionaries names every key once", () => {
  for (const f of FILES) {
    const lines = readFileSync(fileURLToPath(new URL(`../app/_landing/${f}`, import.meta.url)), "utf8").split("\n");
    let lang = "", seen = new Map();
    lines.forEach((l, i) => {
      const b = /^  ([a-z]{2}): \{/.exec(l) || /^export const [A-Za-z0-9_]+ = \{/.exec(l);
      if (b) { lang = b[1] || "file"; seen = new Map(); return; }
      const k = /^ {2,4}"?([A-Za-z0-9_]+)"?\s*:/.exec(l);
      if (!k || !lang) return;
      assert.ok(!seen.has(k[1]), `${f} (${lang}): "${k[1]}" is written on line ${seen.get(k[1])} and again on line ${i + 1}; the second one wins`);
      seen.set(k[1], i + 1);
    });
    assert.ok(lang, `${f}: the dictionary was read`);
  }
});
