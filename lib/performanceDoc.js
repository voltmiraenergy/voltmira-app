// lib/performanceDoc.js: the client's production report, one year of one system: each month's estimate from the offer beside
// what the system made, the total of the months that have a reading, and the warranties. The months and the estimates are the ones
// Service judges the system by (lib/service.js yearMonths), so the paper and the screen cannot disagree. It gives no verdict:
// a month without a reading says so and is left out of both totals. Pure; the PDF is app/api/projects/[id]/performance-pdf.
import { yearMonths } from "./service.js";

/**
 * @returns {{ year, rows: { month, expected, actual: number|null, pct: number|null }[], expected, actual, pct: number|null, missing: number[] } | null}
 *   null when the system is not live, has no estimate, or no whole month of this year has a reading
 */
export function performanceYear(project, readings, today) {
  const y = yearMonths(project, readings, today);
  if (!y || y.firstMonth > y.asOf) return null;
  const rows = [];
  for (let m = y.firstMonth; m <= y.asOf; m++) {
    const expected = Math.round(y.p50[m] || 0);
    const actual = Number.isFinite(y.actual[m]) && y.actual[m] !== null ? Math.round(y.actual[m]) : null;
    rows.push({ month: m, expected, actual, pct: actual !== null && expected > 0 ? Math.round((actual / expected) * 100) : null });
  }
  const read = rows.filter((x) => x.actual !== null);
  if (!read.length) return null;
  const expected = read.reduce((s, x) => s + x.expected, 0), actual = read.reduce((s, x) => s + x.actual, 0);
  return { year: y.year, rows, expected, actual, pct: expected > 0 ? Math.round((actual / expected) * 100) : null, missing: rows.filter((x) => x.actual === null).map((x) => x.month) };
}
