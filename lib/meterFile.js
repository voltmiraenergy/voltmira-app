// lib/meterFile.js: a smart meter's export (a CSV or tab-separated text file) as the 8,760 hours of one year, ready for the hourly path.
//
// It runs in the browser: the file never leaves the person's computer, only the 8,760 hourly figures are sent with the check, and they are
// what the money model uses instead of the illustrative direct-use scenarios (engine/flows.js hourlyFlows). Pure; no I/O.
//
// What it accepts, and what it does with it:
//   columns    one column with the date and time (or a date column and a time column) and one column of readings; the reading column is
//              the one whose header names energy or power (kWh, kW, Wh, W, "consum", "energie", "активная"...), else the only numeric one
//   units      kWh or Wh in each interval, or kW or W as the interval's average power. The unit is read from the header; when the header
//              does not say, the person is asked (needsUnit) and nothing is guessed
//   intervals  15, 30 or 60 minutes, found from the timestamps; readings are added up into whole hours
//   time       local clock time at the site (Europe/Chisinau for Moldova), with summer time, unless the timestamps carry their own offset;
//              each hour is moved to UTC, the hours PVGIS gives the sun in (engine/pvgis.js getHourlyPerKwp)
//   the year   the last 365 days of the file, placed on the days of a 365-day year (29 February is left out). A reading is taken as the
//              START of its interval unless the file shows it is the end (a "24:00" time); a quarter of an hour either way moves
//              very little energy between hours, and the result says which was used
//   gaps       hours with no reading are filled from the same hour on the nearest days that have one, and counted; with more than 1 %
//              of the year missing (88 hours) the file is refused rather than filled
// Formats it does not read are refused with a code; nothing is guessed from a file that does not look like a meter's.

export const METER_LIMITS = { maxBytes: 8 * 1024 * 1024, maxRows: 120_000, maxGapShare: 0.01, minDays: 365 };
const HOURS = 8760;
const MONTH_START_DAY = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const DAYS_IN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const ENERGY_HEAD = /kwh|квт.?ч|wh\b|вт.?ч|energ|энерг|consum|потребл|active|активн|import/i;
// units in a header, as a word of their own ("kWh", "(kW)", "import_kW", "кВт·ч"): a letter on either side makes it part of another word
const UNIT_KWH = /kwh|квт.?ч/i;
const UNIT_WH = /(^|[^a-z])wh($|[^a-z])|(^|[^а-яё])вт.?ч/i;
const UNIT_KW = /(^|[^a-z])kw($|[^a-z])|квт(?!.?ч)/i;
const UNIT_W = /(^|[^a-z])w($|[^a-z])|(^|[^а-яё])вт($|[^а-яё.·])/i;
// a meter that also counts what a solar system sends out has a column for that too: it is never the use
const EXPORT_HEAD = /export|a-|livr|inject|отда|выдач|генер/i;
// a time column whose header says it is the END of the interval
const END_HEAD = /\bend|sf[aâ]r[sș]it|конец|окончан/i;

/** The column separator a text uses: the one that splits the first lines into the same number of fields, most fields first. */
function separatorOf(lines) {
  const sample = lines.slice(0, 20);
  let best = null;
  for (const sep of [";", "\t", ","]) {
    const counts = sample.map((l) => l.split(sep).length);
    const n = counts[counts.length - 1];
    if (n > 1 && counts.filter((c) => c === n).length >= Math.min(sample.length, 3) && (!best || n > best.n)) best = { sep, n };
  }
  return best ? best.sep : null;
}

const unquote = (s) => String(s).trim().replace(/^"(.*)"$/s, "$1").trim();

/** A reading as a number: "1,234" with a comma decimal (no other comma), "1 234,5", "1.234,5", "0.25". Null when it is not a number. */
export function readingOf(raw) {
  let s = unquote(raw).replace(/\s| /g, "");
  if (!s || !/^-?[\d.,]+$/.test(s)) return null;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = (s.match(/,/g).length === 1) ? s.replace(",", ".") : s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * A wall-clock time from a date and a time: { y, mo, d, h, mi, offsetMin|null } or null. Dates are year first (2025-01-31, 2025/01/31) or
 * day first (31.01.2025, 31/01/2025, 31-01-2025); month-first dates are read only when `monthFirst` (decided from the whole file).
 */
export function wallTimeOf(text, { monthFirst = false } = {}) {
  const s = unquote(text);
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(s);
  let y, mo, d, h, mi, tz;
  if (m) { [y, mo, d, h, mi, tz] = [m[1], m[2], m[3], m[4], m[5], m[6]]; }
  else {
    m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T\s,]+(\d{1,2}):(\d{2})(?::\d{2})?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(s);
    if (!m) return null;
    [d, mo, y, h, mi, tz] = monthFirst ? [m[2], m[1], m[3], m[4], m[5], m[6]] : [m[1], m[2], m[3], m[4], m[5], m[6]];
  }
  const out = { y: +y, mo: +mo, d: +d, h: h == null ? null : +h, mi: mi == null ? null : +mi, offsetMin: null };
  if (tz) out.offsetMin = /z/i.test(tz) ? 0 : (tz[0] === "-" ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.replace(":", "").slice(3, 5)));
  if (!(out.mo >= 1 && out.mo <= 12 && out.d >= 1 && out.d <= 31 && out.y >= 2000 && out.y <= 2100)) return null;
  if (out.h != null && !(out.h >= 0 && out.h <= 24 && out.mi >= 0 && out.mi <= 59)) return null;
  return out;
}

const formats = new Map(), offsets = new Map();
/** The UTC offset of a time zone at an instant, in minutes (Intl), kept by the hour: it changes only on the hour. */
function zoneOffsetMin(utcMs, timeZone) {
  const key = timeZone + ":" + Math.floor(utcMs / 3600000);
  if (offsets.has(key)) return offsets.get(key);
  if (!formats.has(timeZone)) formats.set(timeZone, new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }));
  const at = Math.floor(utcMs / 3600000) * 3600000;
  const parts = formats.get(timeZone).formatToParts(new Date(at));
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  const off = Math.round((Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - at) / 60000);
  if (offsets.size > 50_000) offsets.clear();
  offsets.set(key, off);
  return off;
}

/**
 * A local wall time as UTC milliseconds. In the autumn hour that happens twice, the earlier is taken unless it would go back before
 * `after` (the previous reading in the file); a time that does not exist (the spring hour that is skipped) gives null.
 */
export function toUtcMs(w, timeZone, after = -Infinity) {
  const local = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
  if (w.offsetMin != null) return local - w.offsetMin * 60000;
  const fits = [];
  for (const off of new Set([zoneOffsetMin(local - 2 * 3600000, timeZone), zoneOffsetMin(local - 3 * 3600000, timeZone), zoneOffsetMin(local, timeZone)])) {
    const utc = local - off * 60000;
    if (zoneOffsetMin(utc, timeZone) === off) fits.push(utc);
  }
  if (!fits.length) return null;
  fits.sort((a, b) => a - b);
  return fits.find((u) => u > after) ?? fits[fits.length - 1];
}

/** The index of a UTC instant in a 365-day year: (day of year) x 24 + hour; null on 29 February. */
const hourIndex = (ms) => {
  const t = new Date(ms), mo = t.getUTCMonth(), d = t.getUTCDate();
  if (mo === 1 && d === 29) return null;
  return (MONTH_START_DAY[mo] + d - 1) * 24 + t.getUTCHours();
};

/**
 * @param {string} text   the file's text
 * @param {{ timeZone?:string, unit?:"kWh"|"kW"|null }} [o]  the site's time zone; the unit when the person chose it (needsUnit)
 * @returns {{ ok:true, hourly:number[], kwhYear:number, intervalMin:number, unit:string, unitFrom:"header"|"person", from:string, to:string,
 *   filledHours:number, rows:number, labelled:"start"|"end", timeZone:string, ownOffsets:boolean }
 *   | { ok:false, code:string, needsUnit?:boolean, columns?:string[] }}
 *   codes: empty, too_large, no_columns, no_times, no_readings, interval, short, gaps, negative, unit
 */
export function parseMeterFile(text, { timeZone = "Europe/Chisinau", unit = null } = {}) {
  const raw = String(text || "");
  if (!raw.trim()) return { ok: false, code: "empty" };
  if (raw.length > METER_LIMITS.maxBytes) return { ok: false, code: "too_large" };
  const lines = raw.replace(/^﻿/, "").split(/\r\n|\n|\r/).filter((l) => l.trim());
  if (lines.length > METER_LIMITS.maxRows + 50) return { ok: false, code: "too_large" };
  const sep = separatorOf(lines);
  if (!sep) return { ok: false, code: "no_columns" };
  const rows = lines.map((l) => l.split(sep).map(unquote));

  // the header: the last line before the data starts (some exports put a title or the meter's number above it)
  const firstData = rows.findIndex((r) => r.some((c) => wallTimeOf(c) || wallTimeOf(c, { monthFirst: true })));
  if (firstData < 0) return { ok: false, code: "no_times" };
  const head = firstData > 0 ? rows[firstData - 1].map((c) => c.toLowerCase()) : [];
  const data = rows.slice(firstData);
  const width = Math.max(...data.slice(0, 50).map((r) => r.length));

  // where the time is: one column with date and time, or a date column followed by a time column
  const looksDate = (c) => data.slice(0, 50).filter((r) => r[c] != null && (wallTimeOf(r[c]) || wallTimeOf(r[c], { monthFirst: true }))).length >= Math.min(10, data.length);
  const timeCol = [...Array(width).keys()].find(looksDate);
  if (timeCol == null) return { ok: false, code: "no_times" };
  const sample = data.slice(0, 50).map((r) => wallTimeOf(r[timeCol]) || wallTimeOf(r[timeCol], { monthFirst: true })).filter(Boolean);
  const separateTime = sample.every((w) => w.h == null) && data.slice(0, 50).every((r) => /^\d{1,2}:\d{2}(:\d{2})?$/.test(unquote(r[timeCol + 1] || "")));
  if (sample.every((w) => w.h == null) && !separateTime) return { ok: false, code: "no_times" };
  // day first unless the file shows otherwise (a "second" field above 12 somewhere, in a date that is not year first)
  const dayFirstFails = data.some((r) => { const s = unquote(r[timeCol] || ""); const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}/.exec(s); return m && +m[2] > 12; });
  const monthFirst = dayFirstFails;

  // the readings: the column the header names as energy or power, else the only numeric column left
  const skip = new Set([timeCol, ...(separateTime ? [timeCol + 1] : [])]);
  const numeric = [...Array(width).keys()].filter((c) => !skip.has(c) && data.slice(0, 50).filter((r) => readingOf(r[c] ?? "") != null).length >= Math.min(10, data.length));
  if (!numeric.length) return { ok: false, code: "no_readings", columns: head };
  const isNamed = (c) => ENERGY_HEAD.test(head[c] || "") || UNIT_KW.test(head[c] || "") || UNIT_W.test(head[c] || "");
  const named = numeric.filter((c) => isNamed(c) && !EXPORT_HEAD.test(head[c] || ""));
  const valCol = named.length >= 1 ? named[0] : numeric.length === 1 && !EXPORT_HEAD.test(head[numeric[0]] || "") ? numeric[0] : null;
  if (valCol == null) return { ok: false, code: "no_readings", columns: head };
  const h = head[valCol] || "";
  let fromHeader = UNIT_KWH.test(h) ? "kWh" : UNIT_WH.test(h) ? "Wh" : UNIT_KW.test(h) ? "kW" : UNIT_W.test(h) ? "W" : null;
  const theUnit = fromHeader || (unit === "kWh" || unit === "kW" ? unit : null);
  if (!theUnit) return { ok: false, code: "unit", needsUnit: true };

  // every reading in UTC, in the file's order ("24:00" is the next day's 00:00, and shows the readings are labelled at their end)
  const pts = [];
  let last = -Infinity, labelledEnd = END_HEAD.test(head[timeCol] || "") || (separateTime && END_HEAD.test(head[timeCol + 1] || "")), ownOffsets = false;
  for (const r of data) {
    const w = wallTimeOf(r[timeCol], { monthFirst });
    if (!w) continue;
    if (separateTime) { const tm = /^(\d{1,2}):(\d{2})/.exec(unquote(r[timeCol + 1] || "")); if (!tm) continue; w.h = +tm[1]; w.mi = +tm[2]; if (!(w.h <= 24 && w.mi <= 59)) continue; }
    if (w.h == null) continue;
    const v = readingOf(r[valCol] ?? "");
    if (v == null) continue;
    if (w.h === 24) { if (w.mi !== 0) continue; labelledEnd = true; }
    if (w.offsetMin != null) ownOffsets = true;
    const ms = toUtcMs(w, timeZone, last);
    if (ms == null) continue;
    pts.push({ ms, v });
    last = ms;
  }
  if (pts.length < 24 * 30) return { ok: false, code: "short" };
  if (pts.some((p) => p.v < 0)) return { ok: false, code: "negative" };
  pts.sort((a, b) => a.ms - b.ms);

  // the interval: the most common step between readings
  const steps = new Map();
  for (let i = 1; i < Math.min(pts.length, 3000); i++) { const s = Math.round((pts[i].ms - pts[i - 1].ms) / 60000); steps.set(s, (steps.get(s) || 0) + 1); }
  const step = [...steps.entries()].sort((a, b) => b[1] - a[1])[0][0];
  if (![15, 30, 60].includes(step)) return { ok: false, code: "interval" };
  // a reading labelled at the end of its interval belongs to the interval before it
  const end = labelledEnd;
  const shift = end ? -step * 60000 : 0;

  // the last 365 days of the file (366 when they hold a 29 February, which is then left out)
  const lastMs = pts[pts.length - 1].ms + shift;
  let fromMs = lastMs - 365 * 86400000 + step * 60000;
  for (let y = new Date(fromMs).getUTCFullYear(); y <= new Date(lastMs).getUTCFullYear(); y++) {
    const leap = Date.UTC(y, 1, 29);
    if (new Date(leap).getUTCMonth() === 1 && leap + 86400000 > fromMs && leap <= lastMs) fromMs -= 86400000;
  }
  const inYear = pts.filter((p) => p.ms + shift >= fromMs - 1);
  const spanDays = (lastMs - (inYear[0].ms + shift)) / 86400000;
  if (spanDays < 364) return { ok: false, code: "short" };

  // into hours: kWh in each hour of a 365-day year, and how many readings each hour got
  const perHour = 60 / step, kwh = new Array(HOURS).fill(0), count = new Array(HOURS).fill(0);
  const toKwh = (v) => (theUnit === "kWh" ? v : theUnit === "Wh" ? v / 1000 : theUnit === "kW" ? v * (step / 60) : (v / 1000) * (step / 60));
  for (const p of inYear) {
    const i = hourIndex(p.ms + shift);
    if (i == null) continue;
    kwh[i] += toKwh(p.v); count[i]++;
  }
  // an hour with some of its readings is scaled up; an hour with none is filled from the same hour on the nearest days
  let filled = 0;
  const hourly = kwh.map((v, i) => (count[i] >= perHour ? v : count[i] > 0 ? (v * perHour) / count[i] : null));
  const missing = hourly.reduce((n, v, i) => n + (v == null || count[i] < perHour ? 1 : 0), 0);
  if (missing > HOURS * METER_LIMITS.maxGapShare) return { ok: false, code: "gaps" };
  for (let i = 0; i < HOURS; i++) {
    if (hourly[i] != null) continue;
    let got = null;
    for (let k = 1; k <= 7 && got == null; k++) {
      const near = [i - k * 24, i + k * 24].map((j) => (j + HOURS) % HOURS).map((j) => (count[j] > 0 ? hourly[j] : null)).filter((v) => v != null);
      if (near.length) got = near.reduce((a, b) => a + b, 0) / near.length;
    }
    hourly[i] = got ?? 0; filled++;
  }
  const rounded = hourly.map((v) => Math.round(v * 1000) / 1000);
  const total = rounded.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return { ok: false, code: "no_readings", columns: head };
  // the first and last day as the person's calendar shows them (the file's own time zone), not UTC's: an hourly year that starts at
  // midnight in Chisinau starts at 22:00 the day before in UTC
  const iso = (ms) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms)); } catch { return new Date(ms).toISOString().slice(0, 10); } };
  return {
    ok: true, hourly: rounded, kwhYear: Math.round(total), intervalMin: step, unit: theUnit === "Wh" ? "kWh" : theUnit === "W" ? "kW" : theUnit,
    unitFrom: fromHeader ? "header" : "person", from: iso(inYear[0].ms + shift), to: iso(lastMs), filledHours: missing, rows: inYear.length,
    labelled: end ? "end" : "start", timeZone, ownOffsets,
  };
}

/** Twelve monthly totals of an hourly year (kWh), for showing the file back to the person. */
export function monthsOf(hourly) {
  const out = [];
  let h = 0;
  for (let m = 0; m < 12; m++) { let s = 0; for (let k = 0; k < DAYS_IN[m] * 24; k++, h++) s += hourly[h] || 0; out.push(Math.round(s)); }
  return out;
}
