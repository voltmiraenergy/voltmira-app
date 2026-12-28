import { test } from "node:test";
import assert from "node:assert/strict";
import { weekDays, cleanWeek, planJob } from "./studioWeek.js";

const NOW = new Date(2026, 11, 31, 10);   // Thursday
test("a week has dates, also across the new year", () => {
  assert.deepEqual(weekDays(0, NOW), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.equal(weekDays(1, NOW)[0], "2027-01-04");
  assert.equal(weekDays(0, new Date(2027, 0, 3))[0], "2026-12-28", "Sunday belongs to the week that ends");
});

test("invented clients saved by the old calendar are dropped, real jobs keep their weekday", () => {
  const saved = [{ day: 0, client: "Elena Ciobanu", crew: 1 }, { day: 4, jobId: "a", client: "Rusu" }, { day: 1, jobId: "gone", client: "X" }];
  const got = cleanWeek(saved, { jobIds: new Set(["a"]), now: NOW });
  assert.deepEqual(got.map((x) => [x.client, x.date]), [["Rusu", "2027-01-01"]]);
  assert.equal(cleanWeek(saved, { samples: true, now: NOW }).length, 3);
});

test("planning a job again moves it", () => {
  const w = planJob([{ jobId: "a", date: "2026-12-28" }, { jobId: "b", date: "2026-12-28" }], { jobId: "a", date: "2026-12-30" });
  assert.deepEqual(w.map((x) => [x.jobId, x.date]), [["b", "2026-12-28"], ["a", "2026-12-30"]]);
});
