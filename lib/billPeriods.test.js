import { test } from "node:test";
import assert from "node:assert/strict";
import { dayNumber, parsePeriods, mergePeriods, consumptionFromBills } from "./billPeriods.js";

// twelve invented monthly bills for 2025 (the kWh are made up)
const KWH = [520, 470, 410, 330, 280, 250, 260, 255, 290, 360, 440, 510];
const LAST = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (n) => String(n).padStart(2, "0");
const year2025 = KWH.map((kwh, i) => ({ start: `2025-${pad(i + 1)}-01`, end: `2025-${pad(i + 1)}-${LAST[i]}`, kwh }));

test("only real calendar dates count", () => {
  assert.ok(dayNumber("2026-01-31") > 0);
  assert.equal(dayNumber("2026-02-30"), null);
  assert.equal(dayNumber("2026-13-01"), null);
  assert.equal(dayNumber("31.01.2026"), null);
  assert.equal(dayNumber(""), null);
  assert.equal(dayNumber("2024-02-29") - dayNumber("2024-02-28"), 1, "a leap day exists in 2024");
  assert.equal(dayNumber("2025-02-29"), null, "and not in 2025");
});

test("a list of confirmed bills is read from the query form, and a malformed piece is an error, not a skipped bill", () => {
  assert.deepEqual(parsePeriods("2026-01-01:2026-01-31:420;2026-02-01:2026-02-28:380.5"), { ok: true, list: [{ start: "2026-01-01", end: "2026-01-31", kwh: 420 }, { start: "2026-02-01", end: "2026-02-28", kwh: 380.5 }] });
  assert.equal(parsePeriods("").code, "periods_empty");
  assert.equal(parsePeriods("2026-01-01:2026-01-31").code, "periods_invalid");
  assert.equal(parsePeriods("2026-01-01:2026-01-31:abc").code, "periods_invalid");
  assert.equal(parsePeriods(Array(25).fill("2026-01-01:2026-01-31:100").join(";")).code, "periods_too_many");
});

test("bills are put in order, and one that overlaps another is refused (a month counted twice)", () => {
  const ok = mergePeriods([{ start: "2026-02-01", end: "2026-02-28", kwh: 300 }, { start: "2026-01-01", end: "2026-01-31", kwh: 400 }]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.periods.map((p) => p.start), ["2026-01-01", "2026-02-01"]);
  assert.equal(ok.coverageDays, 59);
  assert.equal(ok.totalKwh, 700);
  const overlap = mergePeriods([{ start: "2026-01-01", end: "2026-01-31", kwh: 400 }, { start: "2026-01-31", end: "2026-02-28", kwh: 300 }]);
  assert.deepEqual([overlap.ok, overlap.code, overlap.at], [false, "periods_overlap", [0, 1]]);
});

test("a period has a believable length and a believable amount", () => {
  assert.equal(mergePeriods([{ start: "2026-01-01", end: "2026-01-05", kwh: 40 }]).code, "period_length");
  assert.equal(mergePeriods([{ start: "2026-01-01", end: "2026-09-30", kwh: 4000 }]).code, "period_length");
  assert.equal(mergePeriods([{ start: "2026-02-10", end: "2026-02-01", kwh: 40 }]).code, "periods_invalid");
  assert.equal(mergePeriods([{ start: "2026-01-01", end: "2026-01-31", kwh: 0 }]).code, "period_kwh");
  assert.equal(mergePeriods([{ start: "2026-01-01", end: "2026-01-31", kwh: -5 }]).code, "period_kwh");
  assert.equal(mergePeriods([{ start: "2026-01-01", end: "2026-01-31", kwh: 3_000_000 }]).code, "period_kwh");
  assert.equal(mergePeriods([]).code, "periods_empty");
});

test("one bill is one month and an estimate of a year, never a measured year", () => {
  const r = consumptionFromBills([{ start: "2026-07-01", end: "2026-07-31", kwh: 310 }]);
  assert.equal(r.ok, true);
  assert.equal(r.basis, "bills_estimated");
  assert.equal(r.annualKwh, Math.round((310 / 31) * 365));
  assert.equal(r.months, 1);
  assert.equal(r.bills, 1);
  assert.equal(r.monthly, null);
});

test("a few months of bills are an estimate, with how many months they cover", () => {
  const r = consumptionFromBills(year2025.slice(0, 4));
  assert.equal(r.basis, "bills_estimated");
  assert.equal(r.months, 4);
  assert.equal(r.annualKwh, Math.round(((520 + 470 + 410 + 330) / 120) * 365));
});

test("twelve months of bills are the year, month by month", () => {
  const r = consumptionFromBills(year2025);
  assert.equal(r.basis, "bills_year");
  assert.equal(r.bills, 12);
  assert.equal(r.months, 12);
  assert.equal(r.coverageDays, 365);
  assert.deepEqual(r.monthly, KWH);
  assert.equal(r.annualKwh, KWH.reduce((a, b) => a + b, 0));
});

test("bi-monthly bills cover a year too", () => {
  const six = [];
  for (let i = 0; i < 12; i += 2) six.push({ start: `2025-${pad(i + 1)}-01`, end: `2025-${pad(i + 2)}-${LAST[i + 1]}`, kwh: KWH[i] + KWH[i + 1] });
  const r = consumptionFromBills(six);
  assert.equal(r.basis, "bills_year");
  assert.equal(r.bills, 6);
  // a bill is spread evenly over its days, so the months inside it are an even split; the total stays the total, to rounding
  assert.ok(Math.abs(r.annualKwh - KWH.reduce((a, b) => a + b, 0)) <= 2, "the same year, whichever way it was billed");
  assert.equal(r.monthly.length, 12);
});

test("enough days that miss part of the year are still an estimate (a winter counted twice is not a year)", () => {
  const winters = [...year2025.slice(0, 6), ...year2025.slice(0, 6).map((p) => ({ ...p, start: p.start.replace("2025", "2026"), end: p.end.replace("2025", "2026") }))];
  const r = consumptionFromBills(winters);
  assert.ok(r.coverageDays >= 335);
  assert.equal(r.basis, "bills_estimated");
  assert.equal(r.monthly, null);
});

test("two years of bills average each month", () => {
  const second = year2025.map((p) => ({ ...p, start: p.start.replace("2025", "2026"), end: p.end.replace("2025", "2026"), kwh: p.kwh + 20 }));
  const r = consumptionFromBills([...year2025, ...second]);
  assert.equal(r.basis, "bills_year");
  assert.equal(r.months, 24);
  assert.deepEqual(r.monthly, KWH.map((k) => k + 10));
});

test("an invalid list is passed on as the error it is", () => {
  assert.equal(consumptionFromBills([]).code, "periods_empty");
  assert.equal(consumptionFromBills([{ start: "x", end: "y", kwh: 1 }]).code, "periods_invalid");
});
