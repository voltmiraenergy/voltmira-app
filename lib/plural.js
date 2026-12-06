// lib/plural.js: the word for years or days after a number, in the three languages the offer check speaks. The words are the page's own
// (un_year_one, un_years_few, un_years_many, un_years, and the same for days). A number shown with a fraction takes the form a fraction takes.
//   Russian    1 год, 2 года, 5 лет, 21 год, 4,9 года       1 день, 3 дня, 30 дней
//   Romanian   1 an, 2 ani, 20 de ani, 4,9 ani              1 zi, 7 zile, 30 de zile
//   English    1 year, 2 years, 4.9 years                   1 day, 14 days
const KEYS = {
  years: { one: "un_year_one", few: "un_years_few", many: "un_years_many", other: "un_years" },
  days: { one: "un_day_one", few: "un_days_few", many: "un_days_many", other: "un_days" },
};

/**
 * @param {"years"|"days"} kind
 * @param {number} v      the number as it is shown (rounded to one decimal at most)
 * @param {Function} t    the page's words
 * @param {string} lang
 */
export function countWord(kind, v, t, lang) {
  const k = KEYS[kind];
  const x = Number(v);
  if (!k || !Number.isFinite(x)) return t(k ? k.other : "un_" + kind);
  const tenth = Math.round(Math.abs(x) * 10);
  const frac = tenth % 10 !== 0;
  const n = Math.round(tenth / 10);
  if (lang === "ru") {
    if (frac) return t(k.few);
    const d = n % 10, h = n % 100;
    if (d === 1 && h !== 11) return t(k.one);
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return t(k.few);
    return t(k.many);
  }
  if (lang === "ro") {
    if (frac) return t(k.other);
    if (n === 1) return t(k.one);
    if (n !== 0 && (n % 100 >= 20 || n % 100 === 0)) return t(k.many);
    return t(k.other);
  }
  return !frac && n === 1 ? t(k.one) : t(k.other);
}

export const yearsWord = (v, t, lang) => countWord("years", v, t, lang);
export const daysWord = (v, t, lang) => countWord("days", v, t, lang);
