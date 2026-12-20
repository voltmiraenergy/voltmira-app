// lib/meterFile.test.js: a smart meter's file becomes the 8,760 UTC hours the hourly path uses, or is refused with a code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMeterFile, readingOf, wallTimeOf, toUtcMs, monthsOf } from "./meterFile.js";

const TZ = "Europe/Chisinau";
const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const local = (ms) => { const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return p; };
const pad = (n) => String(n).padStart(2, "0");
const offsetOf = (ms) => { const p = local(ms); return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - ms) / 60000; };
// what the house uses in a quarter of an hour, from the UTC time alone, so the test knows each UTC hour's total
const quarter = (ms) => { const h = new Date(ms).getUTCHours(); return h === 17 ? 0.5 : 0.1; };
const hourIndex = (ms) => { const t = new Date(ms); const start = Date.UTC(t.getUTCFullYear(), 0, 1); return Math.floor((ms - start) / 3600000); };

/** A year of quarter-hour readings for 2025 in local time, as a Moldovan export might write them. */
function quarterFile({ year = 2025, drop = () => false, sep = ";", decimal = ",", head = "Data;Consum activ (kWh)", dayFirst = true } = {}) {
  // local 1 January 00:00 is 31 December 22:00 UTC
  const from = Date.UTC(year - 1, 11, 31, 22), to = Date.UTC(year, 11, 31, 22);
  const rows = [head];
  for (let ms = from; ms < to; ms += 900000) {
    if (drop(ms)) continue;
    const p = local(ms);
    const date = dayFirst ? `${p.day}.${p.month}.${p.year}` : `${p.month}/${p.day}/${p.year}`;
    rows.push(`${date} ${p.hour}:${p.minute}${sep}${String(quarter(ms)).replace(".", decimal)}`);
  }
  return rows.join("\n");
}

test("numbers as meters write them", () => {
  assert.equal(readingOf("0,25"), 0.25);
  assert.equal(readingOf("1 234,5"), 1234.5);
  assert.equal(readingOf("1.234,5"), 1234.5);
  assert.equal(readingOf("1,234.5"), 1234.5);
  assert.equal(readingOf('"0.125"'), 0.125);
  assert.equal(readingOf("kWh"), null);
  assert.equal(readingOf(""), null);
});

test("dates: year first, day first, month first only when told, offsets kept", () => {
  assert.deepEqual(wallTimeOf("2025-03-30 02:15"), { y: 2025, mo: 3, d: 30, h: 2, mi: 15, offsetMin: null });
  assert.deepEqual(wallTimeOf("30.03.2025 02:15"), { y: 2025, mo: 3, d: 30, h: 2, mi: 15, offsetMin: null });
  assert.deepEqual(wallTimeOf("03/30/2025 02:15", { monthFirst: true }), { y: 2025, mo: 3, d: 30, h: 2, mi: 15, offsetMin: null });
  assert.equal(wallTimeOf("03/30/2025 02:15"), null, "day first by default: there is no 30th month");
  assert.equal(wallTimeOf("2025-06-01T12:00:00+03:00").offsetMin, 180);
  assert.equal(wallTimeOf("2025-06-01T09:00:00Z").offsetMin, 0);
  assert.equal(wallTimeOf("hello"), null);
});

test("local time to UTC across Moldova's clock changes", () => {
  // Moldova changes its clocks at 01:00 UTC, as the EU does (time zone data 2026b): on 30 March 2025 03:00 becomes 04:00, so 03:30 does not
  // exist; on 26 October 2025 04:00 becomes 03:00, so 03:30 happens twice
  assert.equal(new Date(toUtcMs({ y: 2025, mo: 1, d: 15, h: 12, mi: 0, offsetMin: null }, TZ)).toISOString(), "2025-01-15T10:00:00.000Z");
  assert.equal(new Date(toUtcMs({ y: 2025, mo: 7, d: 15, h: 12, mi: 0, offsetMin: null }, TZ)).toISOString(), "2025-07-15T09:00:00.000Z");
  assert.equal(toUtcMs({ y: 2025, mo: 3, d: 30, h: 3, mi: 30, offsetMin: null }, TZ), null, "the skipped hour");
  const first = toUtcMs({ y: 2025, mo: 10, d: 26, h: 3, mi: 30, offsetMin: null }, TZ);
  const second = toUtcMs({ y: 2025, mo: 10, d: 26, h: 3, mi: 30, offsetMin: null }, TZ, first);
  assert.equal(new Date(first).toISOString(), "2025-10-26T00:30:00.000Z");
  assert.equal(new Date(second).toISOString(), "2025-10-26T01:30:00.000Z", "the repeated hour, the second time");
});

test("a year of quarter hours in local time becomes 8,760 UTC hours with the right totals", () => {
  const r = parseMeterFile(quarterFile(), { timeZone: TZ });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.hourly.length, 8760);
  assert.equal(r.intervalMin, 15);
  assert.equal(r.unit, "kWh");
  assert.equal(r.unitFrom, "header");
  assert.equal(r.labelled, "start");
  assert.equal(r.filledHours, 0, "summer time was followed: no hour is missing or doubled");
  // every UTC hour: four quarters of 0.1, and 17:00 UTC four of 0.5
  for (let i = 0; i < 8760; i++) {
    const want = i % 24 === 17 ? 2 : 0.4;
    assert.ok(Math.abs(r.hourly[i] - want) < 1e-9, `hour ${i}: ${r.hourly[i]} not ${want}`);
  }
  assert.equal(r.kwhYear, Math.round(365 * (23 * 0.4 + 2)));
  assert.ok(Math.abs(monthsOf(r.hourly).reduce((a, b) => a + b, 0) - r.kwhYear) <= 6, "the months add up to the year (each month is rounded)");
});

test("hourly power in kW with the offsets written in, comma separated", () => {
  const rows = ["timestamp,import_kW,export_kW"];
  for (let ms = Date.UTC(2025, 0, 1); ms < Date.UTC(2026, 0, 1); ms += 3600000) {
    const off = offsetOf(ms), t = new Date(ms + off * 60000);
    const stamp = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${pad(t.getUTCHours())}:00:00+${pad(off / 60)}:00`;
    rows.push(`${stamp},${new Date(ms).getUTCHours() === 6 ? 3 : 0.5},9.9`);
  }
  const r = parseMeterFile(rows.join("\n"), { timeZone: TZ });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.unit, "kW");
  assert.equal(r.intervalMin, 60);
  assert.equal(r.ownOffsets, true);
  assert.equal(r.hourly[6], 3, "06:00 UTC on 1 January, from the import column, never the export one");
  assert.equal(r.hourly[7], 0.5);
  assert.equal(r.kwhYear, Math.round(365 * (23 * 0.5 + 3)));
});

test("a header that does not name the unit: the person is asked, nothing is guessed", () => {
  const text = quarterFile({ head: "Data;Valoare" });
  const asked = parseMeterFile(text, { timeZone: TZ });
  assert.deepEqual(asked, { ok: false, code: "unit", needsUnit: true });
  const kwh = parseMeterFile(text, { timeZone: TZ, unit: "kWh" });
  assert.equal(kwh.ok, true);
  assert.equal(kwh.unitFrom, "person");
  const kw = parseMeterFile(text, { timeZone: TZ, unit: "kW" });
  assert.ok(Math.abs(kw.kwhYear - kwh.kwhYear / 4) <= 1, "the same numbers read as power are a quarter of the energy in a quarter hour");
});

test("readings labelled at the end of their interval (24:00) are moved back to the interval they close", () => {
  const rows = ["Date;Time;Energy kWh"];
  for (let ms = Date.UTC(2024, 11, 31, 22); ms < Date.UTC(2025, 11, 31, 22); ms += 3600000) {
    const p = local(ms + 3600000); // the end of the hour, as the meter writes it
    const startDay = local(ms);
    const isMidnight = p.hour === "00" && p.minute === "00";
    const day = isMidnight ? startDay : p; // "24:00" belongs to the day the hour started in
    rows.push(`${day.day}.${day.month}.${day.year};${isMidnight ? "24:00" : `${p.hour}:${p.minute}`};${new Date(ms).getUTCHours() === 10 ? 2 : 1}`);
  }
  const r = parseMeterFile(rows.join("\n"), { timeZone: TZ });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.labelled, "end");
  assert.equal(r.hourly[10], 2, "10:00 to 11:00 UTC on 1 January");
  assert.equal(r.hourly[11], 1);
});

test("a few missing hours are filled and counted; more than 1 % of the year is refused", () => {
  const start = Date.UTC(2025, 5, 10);
  const few = parseMeterFile(quarterFile({ drop: (ms) => ms >= start && ms < start + 10 * 3600000 }), { timeZone: TZ });
  assert.equal(few.ok, true);
  assert.equal(few.filledHours, 10);
  const i = hourIndex(start);
  assert.ok(Math.abs(few.hourly[i] - 0.4) < 1e-9, "filled from the same hour on the nearest days");
  const many = parseMeterFile(quarterFile({ drop: (ms) => ms >= start && ms < start + 100 * 3600000 }), { timeZone: TZ });
  assert.deepEqual(many, { ok: false, code: "gaps" });
});

test("files that are not a year of meter readings are refused with a code", () => {
  assert.equal(parseMeterFile("", {}).code, "empty");
  assert.equal(parseMeterFile("hello\nworld", {}).code, "no_columns");
  const half = quarterFile().split("\n").slice(0, 17000).join("\n");
  assert.equal(parseMeterFile(half, { timeZone: TZ }).code, "short");
  const negative = quarterFile().replace(/;0,1$/m, ";-0,1");
  assert.equal(parseMeterFile(negative, { timeZone: TZ }).code, "negative");
  const fiveMin = ["Data;kWh", ...Array.from({ length: 2000 }, (_, k) => { const p = local(Date.UTC(2025, 0, 1) + k * 300000); return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute};0,1`; })].join("\n");
  assert.equal(parseMeterFile(fiveMin, { timeZone: TZ }).code, "interval");
});

test("month-first dates are recognised from a day above 12", () => {
  const r = parseMeterFile(quarterFile({ dayFirst: false, sep: ",", decimal: ".", head: "Date,Usage kWh" }), { timeZone: TZ });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.filledHours, 0);
});

test("a file that runs longer than a year keeps its last 365 days", () => {
  const two = quarterFile({ year: 2024 }).split("\n").slice(1);
  const text = [quarterFile({ year: 2023 }), ...two].join("\n");
  const r = parseMeterFile(text, { timeZone: TZ });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.to, "2024-12-31");
  assert.equal(r.from, "2024-01-01", "the window's days in the file's own time zone: midnight in Chisinau is 22:00 the day before in UTC");
  assert.ok(r.filledHours <= 24, "29 February 2024 is left out and its neighbours stand in for at most a day");
});
