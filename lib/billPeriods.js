// lib/billPeriods.js — from confirmed bills to a consumption the estimate can use. Pure.
//
// A bill is a period (from, to) and the kWh consumed in it. A person who confirms several bills gives a list of them; this turns
// the list into one number for a year and says how it got there. It never invents a month: what the bills cover is what is used.
//
//   - Periods must not overlap (a bill counted twice would double a month) and must each be a plausible billing length.
//   - Twelve months or more of bills (335 days or more) that touch every month of the year give "bills_year": the use of each
//     calendar month (day by day within each bill) and their sum as the yearly use.
//   - Anything shorter gives "bills_estimated": the average day of the bills times 365, and the answer says it is an estimate
//     (one winter bill and one summer bill describe different years). A single bill is one month, never "a year".
//
// Dates are ISO (YYYY-MM-DD) and both ends count, so 2026-01-01 to 2026-01-31 is 31 days.

export const MIN_PERIOD_DAYS = 20;
export const MAX_PERIOD_DAYS = 100;
export const MAX_PERIODS = 24;
export const YEAR_COVERAGE_DAYS = 335;
export const MAX_PERIOD_KWH = 2_000_000;

const DAY = 86_400_000;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** A real calendar date in YYYY-MM-DD form, as a UTC day number, else null. */
export function dayNumber(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  return Math.round(t / DAY);
}

/** "2026-01-01:2026-01-31:420;2026-02-01:2026-02-28:380" to a list. A malformed piece is an error, not a skipped bill. */
export function parsePeriods(str) {
  const parts = String(str || "").split(";").map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return { ok: false, code: "periods_empty" };
  if (parts.length > MAX_PERIODS) return { ok: false, code: "periods_too_many" };
  const list = [];
  for (const p of parts) {
    const m = /^(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2}):(\d+(?:\.\d+)?)$/.exec(p);
    if (!m) return { ok: false, code: "periods_invalid" };
    list.push({ start: m[1], end: m[2], kwh: Number(m[3]) });
  }
  return { ok: true, list };
}

/**
 * Check a list of confirmed bills and put it in order.
 * @param {{start:string,end:string,kwh:number}[]} list
 * @returns {{ ok: true, periods: object[], coverageDays: number, totalKwh: number }
 *   | { ok: false, code: "periods_empty"|"periods_too_many"|"periods_invalid"|"period_length"|"period_kwh"|"periods_overlap", at?: number[] }}
 */
export function mergePeriods(list) {
  if (!Array.isArray(list) || !list.length) return { ok: false, code: "periods_empty" };
  if (list.length > MAX_PERIODS) return { ok: false, code: "periods_too_many" };
  const periods = [];
  for (const [i, p] of list.entries()) {
    const a = dayNumber(p?.start), b = dayNumber(p?.end);
    if (a == null || b == null || b < a) return { ok: false, code: "periods_invalid", at: [i] };
    const days = b - a + 1;
    if (days < MIN_PERIOD_DAYS || days > MAX_PERIOD_DAYS) return { ok: false, code: "period_length", at: [i] };
    const kwh = Number(p.kwh);
    if (!Number.isFinite(kwh) || kwh <= 0 || kwh > MAX_PERIOD_KWH) return { ok: false, code: "period_kwh", at: [i] };
    periods.push({ start: p.start, end: p.end, a, b, days, kwh });
  }
  periods.sort((x, y) => x.a - y.a);
  for (let i = 1; i < periods.length; i++) {
    if (periods[i].a <= periods[i - 1].b) return { ok: false, code: "periods_overlap", at: [i - 1, i] };
  }
  return {
    ok: true,
    periods: periods.map(({ start, end, days, kwh }) => ({ start, end, days, kwh })),
    coverageDays: periods.reduce((s, p) => s + p.days, 0),
    totalKwh: periods.reduce((s, p) => s + p.kwh, 0),
  };
}

/**
 * The yearly use the confirmed bills support, and how they support it.
 * @returns {{ ok: true, basis: "bills_year"|"bills_estimated", annualKwh: number, coverageDays: number, months: number, bills: number,
 *   monthly: number[]|null } | { ok: false, code: string, at?: number[] }}
 */
export function consumptionFromBills(list) {
  const m = mergePeriods(list);
  if (!m.ok) return m;
  const perDay = m.totalKwh / m.coverageDays;
  const months = Math.max(1, Math.round(m.coverageDays / 30.4));
  const estimated = () => ({ ok: true, basis: "bills_estimated", annualKwh: Math.round(perDay * 365), coverageDays: m.coverageDays, months, bills: m.periods.length, monthly: null });
  if (m.coverageDays < YEAR_COVERAGE_DAYS) return estimated();
  // a year of bills: the use of each calendar month, from the days the bills cover (the average over the years when there are more than one)
  const sum = Array(12).fill(0), seen = Array(12).fill(0);
  for (const p of m.periods) {
    const rate = p.kwh / p.days;
    for (let d = dayNumber(p.start); d <= dayNumber(p.end); d++) {
      const mo = new Date(d * DAY).getUTCMonth();
      sum[mo] += rate; seen[mo] += 1;
    }
  }
  // enough days is not enough: a winter counted twice and no summer is still an estimate of a year, not the year
  if (!seen.every((n) => n > 0)) return estimated();
  const monthly = sum.map((s, i) => Math.round((s / seen[i]) * MONTH_DAYS[i]));
  return { ok: true, basis: "bills_year", annualKwh: monthly.reduce((a, b) => a + b, 0), coverageDays: m.coverageDays, months, bills: m.periods.length, monthly };
}
