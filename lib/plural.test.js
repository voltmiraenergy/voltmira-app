// The word a count takes (lib/plural.js, 2026-12-06). The offer check printed "1 values are not backed", "30 zile", "24 module" and
// "12,5 лет"; every sentence with a count now names its forms, and each one is run here at 1, 2, 5, 21 and 12.5 in every language.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { countForm, countValue, fillWords, countWord } from "./plural.js";
import { VERIFY_RO } from "../app/_landing/i18n-verify-ro.mjs";
import { VERIFY_RU } from "../app/_landing/i18n-verify-ru.mjs";
import { wordsFor } from "./verifyWords.js";

const markup = fs.readFileSync(new URL("../app/_landing/verify.html", import.meta.url), "utf8");
const english = Object.fromEntries([...markup.matchAll(/<span data-k="[^"]+" data-i18n="([^"]+)">([\s\S]*?)<\/span>/g)].map((m) => [m[1], m[2]]));
const DICTS = { en: english, ro: { ...english, ...VERIFY_RO }, ru: { ...english, ...VERIFY_RU } };
const fmt = (lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });

test("the form of a count, by each language's rule", () => {
  const forms = (lang) => [0, 1, 2, 5, 11, 19, 20, 21, 22, 25, 100, 101, 111, 12.5].map((n) => countForm(n, lang)).join(" ");
  assert.equal(forms("en"), "other one other other other other other other other other other other other other");
  assert.equal(forms("ro"), "other one other other other other many many many many many other other other");
  assert.equal(forms("ru"), "many one few many many many many one few many many one many few");
});

test("a value formatted for the language is read back as its number", () => {
  assert.equal(countValue("1.234", "ro"), 1234);
  assert.equal(countValue("12,5", "ro"), 12.5);
  assert.equal(countValue("1,234", "en"), 1234);
  assert.equal(countValue("12.5", "en"), 12.5);
  assert.equal(countValue("1 234", "ru"), 1234);
  assert.equal(countValue("12,5", "ru"), 12.5);
  assert.equal(countValue(7, "ro"), 7);
  assert.equal(countValue("beyond the 25-year horizon", "en"), null);
  assert.equal(countValue("?", "ro"), null);
});

test("the sentences read right at 1, 2, 5 and 21", () => {
  const ro = (k, p) => fillWords(VERIFY_RO["vf_js_" + k], p, "ro");
  const ru = (k, p) => fillWords(VERIFY_RU["vf_js_" + k], p, "ru");
  const en = (k, p) => fillWords(english["vf_js_" + k], p, "en");
  assert.equal(ro("rc_validity_ok", { days: "30" }), "Oferta este valabilă 30 de zile, timp suficient pentru comparații.");
  assert.equal(ro("rc_validity_short", { days: "7" }), "Oferta este valabilă doar 7 zile. Un termen scurt lasă puțin timp pentru comparații: cere mai mult.");
  assert.equal(ro("rc_layout_count_off", { layoutModules: "24", offeredPanels: "18" }), "Configurația cuprinde 24 de module, dar oferta listează 18 panouri.");
  assert.equal(ro("cf_notice", { n: 1 }), "1 valoare nu este susținută de textul documentului. Este marcată.");
  assert.equal(ro("cf_notice", { n: 3 }), "3 valori nu sunt susținute de textul documentului. Sunt marcate.");
  assert.equal(ro("sh_findings", { n: "21" }), "21 de constatări");
  assert.equal(ro("rc_battery_within_warranty", { payback: "8,5", warranty: "10" }), "Bateria s-ar amortiza în aproximativ 8,5 ani, în cadrul garanției ei de 10 ani.");
  assert.equal(ro("rc_battery_beyond_warranty", { payback: "25", warranty: "1" }), "Bateria ar avea nevoie de aproximativ 25 de ani pentru a se amortiza, mai mult decât garanția ei de 1 an.");
  assert.equal(ro("rc_arith_lines_ok", { checked: "1" }), "Cantitatea înmulțită cu prețul unitar dă totalul liniei pe singura linie cu preț.");
  assert.equal(ro("rc_arith_lines_ok", { checked: "6" }), "Cantitatea înmulțită cu prețul unitar dă totalul liniei pe toate cele 6 linii cu preț.");
  assert.equal(ro("pv_pages_n", { n: 1 }), "1 pagină citită");
  assert.equal(ro("pv_chars", { n: "1.234" }), "1.234 de caractere");
  assert.equal(en("cf_notice", { n: 1 }), "1 value is not backed by the text of the document. It is marked.");
  assert.equal(en("pv_pages_n", { n: 2 }), "2 pages");
  assert.equal(en("rc_payback_faster", { claimed: "1", best: "4.5" }), "The claimed payback (1 year) is faster than our most optimistic case (4.5 years).");
  assert.equal(en("as_tally", { ok: 4, attention: 1, problem: 1, incomplete: 0 }), "4 supported, 1 needs clarification, 1 potential issue, 0 without enough data");
  assert.equal(ru("rc_payback_faster", { claimed: "12,5", best: "21" }), "Заявленная окупаемость (12,5 года) быстрее нашего самого оптимистичного случая (21 год).");
  assert.equal(ru("rc_layout_count_off", { layoutModules: "24", offeredPanels: "22" }), "В схеме 24 модуля, а в предложении указано 22 панели.");
  assert.equal(ru("as_tally", { ok: 5, attention: 1, problem: 5, incomplete: 2 }), "5 подтверждено, 1 требует уточнений, 5 возможных проблем, 2 без достаточных данных");
});

test("a value that is a sentence of its own takes no word after it", () => {
  assert.equal(fillWords("({worst#year|years})", { worst: "beyond the 25-year horizon" }, "en"), "(beyond the 25-year horizon)");
  assert.equal(fillWords("{n#a|b} {x}", {}, "en"), "{n#a|b} {x}", "a missing value stays visible");
});

test("every count sentence of the offer check fills cleanly at 1, 2, 5, 21 and 12.5, in every language", () => {
  const withForms = Object.keys(english).filter((k) => /\{\w+#/.test(english[k]) || /\{\w+#/.test(VERIFY_RO[k] || "") || /\{\w+#/.test(VERIFY_RU[k] || ""));
  assert.ok(withForms.length >= 24, `the count sentences are found (${withForms.length})`);
  for (const lang of ["en", "ro", "ru"]) {
    for (const k of withForms) {
      const s = DICTS[lang][k];
      for (const n of [1, 2, 5, 21, 12.5]) {
        const p = {};
        for (const m of s.matchAll(/\{(\w+)(#?)/g)) p[m[1]] = m[2] ? fmt(lang).format(n) : p[m[1]] || "0";
        const out = fillWords(s, p, lang);
        assert.ok(!/[{}#|]/.test(out), `${lang} ${k} at ${n}: ${out}`);
        if (lang === "ro" && n === 21) assert.ok(!/\b21 (?!de\b)[a-zăâîșț]/.test(out.replace(/\b21 kWp?\b/g, "")) || /\b21 (în|până|și|din|necesită|fără|au|cu)\b/.test(out), `ro ${k} at 21 says "de": ${out}`);
        if (lang === "en" && n === 1) assert.ok(!/\b1 (pages|sheets|characters|values|lines|years|days|modules|panels|items|findings|potential issues)\b/.test(out), `en ${k} at 1: ${out}`);
      }
    }
  }
});

test("the page, the saved view and the report all fill a count the same way", () => {
  const t = wordsFor("ro");
  assert.equal(t("rc_validity_ok", { days: "30" }), "Oferta este valabilă 30 de zile, timp suficient pentru comparații.");
  const dom = fs.readFileSync(new URL("../app/_verify/dom.js", import.meta.url), "utf8");
  assert.match(dom, /export const fill = \(s, p, lang\) => fillWords\(s, p, lang\)/);
  assert.match(fs.readFileSync(new URL("../app/_verify/viewer.js", import.meta.url), "utf8"), /fill\(T\[k\] != null \? T\[k\] : k, p, data\.lang/);
  // the unit words keep their old behaviour
  const T = { un_year_one: "an", un_years: "ani", un_years_many: "de ani", un_years_few: "ani" };
  assert.equal(countWord("years", 20, (k) => T[k], "ro"), "de ani");
  assert.equal(countWord("years", 4.9, (k) => T[k], "ro"), "ani");
});
