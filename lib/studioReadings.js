// lib/studioReadings.js — the Workshop's monthly production readings, kept per calendar year.
//
// They were twelve boxes with no year (one array). In January that broke twice: the nightly portal sync only took months of the new
// year, so December was never filled, and from February last year's months were read as this year's (2026-12-28). The saved value is now
// { "2026": [12], "2027": [12] }; an array saved before counts as LEGACY_YEAR, the only year it can have been written in.
//
// Pure.

export const LEGACY_YEAR = 2026;
const twelve = (a) => Array.from({ length: 12 }, (_, i) => (Array.isArray(a) && a[i] != null ? String(a[i]) : ""));
const filled = (a) => a.some((v) => v !== "" && Number.isFinite(Number(v)));

/** Every year saved, as { [year]: string[12] }. Takes either shape. */
export function readingsByYear(value) {
  if (Array.isArray(value)) return filled(twelve(value)) ? { [LEGACY_YEAR]: twelve(value) } : {};
  if (!value || typeof value !== "object") return {};
  const out = {};
  for (const [y, a] of Object.entries(value)) if (/^20\d\d$/.test(y) && Array.isArray(a)) out[y] = twelve(a);
  return out;
}

/** The twelve readings of one year ("" where there is none). */
export const readingsOf = (value, year) => readingsByYear(value)[year] || twelve(null);

/** The value to save after one year's twelve readings changed. */
export function withReadings(value, year, twelveValues) {
  const all = { ...readingsByYear(value), [year]: twelve(twelveValues) };
  if (!filled(all[year])) delete all[year];
  return all;
}

/** Whether anything was ever read. */
export const hasReadings = (value) => Object.values(readingsByYear(value)).some(filled);

/** The year whose months are being read now: the one of the last month that is over (in January, last year). */
export const readingYear = (now = new Date()) => (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());

/** The years to offer: those with readings and the one being read, newest first. */
export const readingYears = (value, now = new Date()) =>
  [...new Set([...Object.keys(readingsByYear(value)).map(Number), readingYear(now)])].sort((a, b) => b - a);
