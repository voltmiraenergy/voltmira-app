// lib/sunmath.test.js: the sun's position, sunrise and sunset, the time zone, and the baked PVGIS table that the homepage's sun instrument draws.
// The expected values are derived independently of the code (the hour-angle formula for day length and sunrise bearing, the noon elevation 90 - lat + declination),
// so a wrong formula cannot agree with them by accident.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { sunPosition, sunDay, utcOffsetHours, localToMs, clock, nowInChisinau, powerAt, energyKwh } from "../public/landing/v11/sunmath.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "app", "_landing", "sun-data-v11.json"), "utf8"));
const LAT = 47.0105, LON = 28.8638, RAD = Math.PI / 180;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (tolerance ${tol})`);

test("at solar noon the sun is due south and as high as 90 - latitude + declination, at the solstices and the equinoxes", () => {
  // [date, declination of the sun that day, in degrees]
  for (const [m, d, dec] of [[6, 21, 23.44], [12, 21, -23.44], [3, 20, 0], [9, 23, 0]]) {
    const day = sunDay(2026, m, d, LAT, LON);
    const p = sunPosition(localToMs(2026, m, d, day.noon), LAT, LON);
    near(p.elevation, 90 - LAT + dec, 0.25, `noon elevation on ${m}/${d}`);
    near(p.azimuth, 180, 0.8, `noon azimuth on ${m}/${d}`);
  }
});

test("the length of the day and the bearing of sunrise match the hour-angle formula, in Chișinău", () => {
  const phi = LAT * RAD;
  for (const [m, d, dec] of [[6, 21, 23.44], [12, 21, -23.44]]) {
    const delta = dec * RAD;
    const H0 = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(phi) * Math.sin(delta)) / (Math.cos(phi) * Math.cos(delta))) / RAD;   // degrees
    const expectedMinutes = (2 * H0 / 15) * 60;
    const day = sunDay(2026, m, d, LAT, LON);
    near(day.length, expectedMinutes, 4, `day length on ${m}/${d}`);
    // bearing of the sunrise point: cos(az) = sin(dec) / cos(lat), east of north
    const az = Math.acos(Math.sin(delta) / Math.cos(phi)) / RAD;
    const p = sunPosition(localToMs(2026, m, d, day.rise + 1), LAT, LON);
    near(p.azimuth, az, 1.2, `sunrise azimuth on ${m}/${d}`);
  }
  const jun = sunDay(2026, 6, 21, LAT, LON), dec = sunDay(2026, 12, 21, LAT, LON);
  assert.ok(jun.length > 15 * 60 && jun.length < 16.2 * 60, "about 16 hours of daylight at midsummer");
  assert.ok(dec.length > 8 * 60 && dec.length < 9 * 60, "about 8.5 hours at midwinter");
});

test("midsummer sunrise and sunset in Chișinău fall where the clock says they do (summer time, UTC+3)", () => {
  const day = sunDay(2026, 6, 21, LAT, LON);
  assert.equal(day.offset, 3);
  // solar noon at 28.86 E is 10:04 UTC minus about 2 minutes for the equation of time = about 13:06 on the clock
  near(day.noon, 13 * 60 + 6, 6, "solar noon on the clock");
  assert.match(clock(day.rise), /^05:(0|1|2)\d$/, "sunrise around 05:10");
  assert.match(clock(day.set), /^(20:5\d|21:0\d)$/, "sunset around 21:00");
});

test("summer time starts on the last Sunday of March and ends on the last Sunday of October", () => {
  assert.equal(utcOffsetHours(2026, 3, 28), 2);   // the Saturday before
  assert.equal(utcOffsetHours(2026, 3, 29), 3);   // the last Sunday of March 2026
  assert.equal(utcOffsetHours(2026, 10, 24), 3);
  assert.equal(utcOffsetHours(2026, 10, 25), 2);  // the last Sunday of October 2026
  assert.equal(utcOffsetHours(2026, 12, 21), 2);
  assert.equal(utcOffsetHours(2026, 6, 21), 3);
  assert.equal(utcOffsetHours(2027, 3, 28), 3);   // 28 March 2027 is the last Sunday of March that year
});

test("a local clock time and the moment it names agree both ways, whatever the visitor's own time zone", () => {
  // 12:00 on 21 June 2026 in Moldova is 09:00 UTC
  assert.equal(new Date(localToMs(2026, 6, 21, 720)).toISOString(), "2026-06-21T09:00:00.000Z");
  assert.equal(new Date(localToMs(2026, 12, 21, 720)).toISOString(), "2026-12-21T10:00:00.000Z");
  const n = nowInChisinau(new Date("2026-06-21T09:00:00Z"));
  assert.deepEqual([n.y, n.m, n.d, n.minutes], [2026, 6, 21, 720]);
  const w = nowInChisinau(new Date("2026-12-21T22:30:00Z"));   // already the next day in Moldova
  assert.deepEqual([w.y, w.m, w.d, w.minutes], [2026, 12, 22, 30]);
});

test("the sun is below the horizon at night and above it at noon, and the day's arc rises and falls once", () => {
  const day = sunDay(2026, 6, 21, LAT, LON);
  assert.ok(sunPosition(localToMs(2026, 6, 21, 120), LAT, LON).elevation < -10);
  let prev = -90, peaks = 0, up = true;
  for (let min = day.rise; min <= day.set; min += 10) {
    const e = sunPosition(localToMs(2026, 6, 21, min), LAT, LON).elevation;
    if (up && e < prev) { peaks++; up = false; }
    if (!up && e > prev + 0.01) peaks += 10;   // a second rise would be a bug
    prev = e;
  }
  assert.equal(peaks, 1);
});

test("the baked PVGIS table: every month adds up to PVGIS's own monthly figure, the year is the quoted one, and the shape is a day", () => {
  const days = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  assert.equal(DATA.meanW.length, 12);
  DATA.meanW.forEach((row, m) => {
    assert.equal(row.length, 24);
    const monthKwh = (row.reduce((a, b) => a + b, 0) / 1000) * days[m];
    near(monthKwh, DATA.monthly[m], 0.6, `month ${m + 1}`);
  });
  near(DATA.monthly.reduce((a, b) => a + b, 0), DATA.year, 2, "the months add up to the year");
  assert.equal(DATA.year, 1214, "the figure the page quotes for Chișinău");
  // night is dark: no output in the small hours (UTC 0-1 is 02-04 local) in any month, and a clear peak around solar noon in June
  for (const row of DATA.meanW) { assert.ok(row[0] < 1 && row[1] < 1); }
  const june = DATA.meanW[5], peakHour = june.indexOf(Math.max(...june));
  assert.ok(peakHour >= 9 && peakHour <= 11, `June's peak is near 10 UTC (13 local), found ${peakHour}`);
});

test("power and energy read from the table agree with it: a day's energy equals the sum of the hours, and noon beats morning", () => {
  const y = 2026;
  for (const m of [1, 6, 12]) {
    const kwh = energyKwh(DATA.meanW, y, m, 15);
    const sumHours = DATA.meanW[m - 1].reduce((a, b) => a + b, 0) / 1000;
    near(kwh, sumHours, sumHours * 0.02, `energy of a day in month ${m}`);
  }
  const noon = powerAt(DATA.meanW, y, 6, 21, 13 * 60), morning = powerAt(DATA.meanW, y, 6, 21, 8 * 60), night = powerAt(DATA.meanW, y, 6, 21, 2 * 60);
  assert.ok(noon > morning && morning > night && night < 1, `${noon} > ${morning} > ${night}`);
  // scaling a roof's own yield scales the day
  near(energyKwh(DATA.meanW, y, 6, 21, 1440, 1.1), energyKwh(DATA.meanW, y, 6, 21) * 1.1, 0.01);
});

test("the headline facts of the homepage are true of the data: 15 % over Berlin, June at 3.5 times December or more, December under a third of June", () => {
  const e = Object.fromEntries(DATA.cities.map((c) => [c.id, c.e]));
  near((e.chi / e.ber - 1) * 100, 15, 0.6, "Chișinău over Berlin, percent");
  assert.ok(DATA.monthly[5] / DATA.monthly[11] >= 3.5, "June at 3.5 times December or more");
  assert.ok(DATA.monthly[11] / DATA.monthly[5] < 1 / 3, "December under a third of June");
  assert.deepEqual(DATA.cities.map((c) => c.e), [...DATA.cities.map((c) => c.e)].sort((a, b) => a - b), "the cities are in ascending order");
  assert.equal(DATA.cities.filter((c) => c.md).length, 3);
  assert.ok(DATA.cities.find((c) => c.id === "chi").md);
});
