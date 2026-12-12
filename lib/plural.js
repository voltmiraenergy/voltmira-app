// lib/plural.js: the word a count takes, in the three languages the offer check speaks. A number shown with a fraction takes the form a
// fraction takes.
//   Russian    1 год, 2 года, 5 лет, 21 год, 4,9 года       1 день, 3 дня, 30 дней
//   Romanian   1 an, 2 ani, 20 de ani, 4,9 ani              1 zi, 7 zile, 30 de zile
//   English    1 year, 2 years, 4.9 years                   1 day, 14 days
//
// Two ways in:
//  - countWord / yearsWord / daysWord: the unit word alone, from the page's own words (un_year_one, un_years_few, un_years_many, un_years, and
//    the same for days);
//  - fillWords: a sentence's placeholders, where "{name#form|form|form}" writes the count followed by the word its form takes (2026-12-06; the
//    checker used to print "1 values", "30 zile", "24 module", "12,5 лет"). The forms are listed in the language's own order:
//      English    {n#page|pages}                    one | other
//      Romanian   {n#pagină|pagini|de pagini}       one | 2 to 19 and fractions | 20 and up ("de")
//      Russian    {n#страница|страницы|страниц}     one | 2 to 4 and fractions | 5 and up
//    A form may hold "#" where the number goes ("{n#the one line|all # lines}"); then the forms without "#" leave the number out. With no
//    "#" in any form, the number comes first. A value that is not a
//    number (a sentence of its own, like "beyond the 25-year horizon") is written alone, with no word after it.
const KEYS = {
  years: { one: "un_year_one", few: "un_years_few", many: "un_years_many", other: "un_years" },
  days: { one: "un_day_one", few: "un_days_few", many: "un_days_many", other: "un_days" },
};

/** "one", "few", "many" or "other": the form a count takes in a language (Russian one|few|many, Romanian one|other|many, English one|other). */
export function countForm(v, lang) {
  const x = Number(v);
  if (!Number.isFinite(x)) return "other";
  const tenth = Math.round(Math.abs(x) * 10);
  const frac = tenth % 10 !== 0;
  const n = Math.round(tenth / 10);
  if (lang === "ru") {
    if (frac) return "few";
    const d = n % 10, h = n % 100;
    if (d === 1 && h !== 11) return "one";
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return "few";
    return "many";
  }
  if (lang === "ro") {
    if (frac) return "other";
    if (n === 1) return "one";
    if (n !== 0 && (n % 100 >= 20 || n % 100 === 0)) return "many";
    return "other";
  }
  return !frac && n === 1 ? "one" : "other";
}

/**
 * @param {"years"|"days"} kind
 * @param {number} v      the number as it is shown (rounded to one decimal at most)
 * @param {Function} t    the page's words
 * @param {string} lang
 */
export function countWord(kind, v, t, lang) {
  const k = KEYS[kind];
  if (!k || !Number.isFinite(Number(v))) return t(k ? k.other : "un_" + kind);
  return t(k[countForm(v, lang)]);
}

export const yearsWord = (v, t, lang) => countWord("years", v, t, lang);
export const daysWord = (v, t, lang) => countWord("days", v, t, lang);

const ORDER = { en: ["one", "other"], ro: ["one", "other", "many"], ru: ["one", "few", "many"] };
const SEPS = {};
function seps(lang) {
  if (SEPS[lang]) return SEPS[lang];
  let group = ",", decimal = ".";
  try {
    for (const p of new Intl.NumberFormat(lang || "en").formatToParts(1234567.5)) {
      if (p.type === "group") group = p.value;
      if (p.type === "decimal") decimal = p.value;
    }
  } catch { /* the English separators */ }
  return (SEPS[lang] = { group, decimal });
}

/** The number a placeholder's value stands for: a number as it is, or text formatted for the language ("1.234", "12,5", "1 234"); else null. */
export function countValue(v, lang) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v == null) return null;
  const { group, decimal } = seps(lang);
  const s = String(v).trim().split(group).join("").replace(/[\s  ]/g, "").split(decimal).join(".");
  return /^-?\d+(?:\.\d+)?$/.test(s) ? Number(s) : null;
}

/** "{name}" placeholders filled from params, and "{name#forms}" with the word the count takes. A missing value leaves the placeholder, so a test sees the gap. */
export function fillWords(s, p, lang) {
  const order = ORDER[lang] || ORDER.en;
  return String(s).replace(/\{(\w+)(?:#([^{}]*))?\}/g, (m, k, forms) => {
    const v = p && p[k] != null ? p[k] : null;
    if (v == null) return m;
    if (forms == null) return v;
    const x = countValue(v, lang);
    if (x == null) return String(v);
    const list = forms.split("|");
    const i = order.indexOf(countForm(x, lang));
    const form = list[Math.min(i < 0 ? 1 : i, list.length - 1)];
    // when any form says where the number goes, each one does (a form without "#" then leaves the number out: "the one line")
    return list.some((f) => f.includes("#")) ? form.split("#").join(String(v)) : `${v} ${form}`;
  });
}
