import { test } from "node:test";
import assert from "node:assert/strict";
import { readingsOf, withReadings, hasReadings, readingYear, readingYears, readingsByYear } from "./studioReadings.js";

test("readings saved without a year are last year's in 2027, not this year's", () => {
  const old = ["100", "", "300", "", "", "", "", "", "", "", "", ""];
  assert.equal(readingsOf(old, 2026)[2], "300");
  assert.deepEqual(readingsOf(old, 2027), Array(12).fill(""));
  const next = withReadings(old, 2027, ["90"]);
  assert.equal(next[2026][0], "100");
  assert.equal(next[2027][0], "90");
});

test("in January the month being read is December of the year before", () => {
  assert.equal(readingYear(new Date(2027, 0, 5)), 2026);
  assert.equal(readingYear(new Date(2027, 1, 5)), 2027);
  assert.deepEqual(readingYears({ 2026: ["1"] }, new Date(2027, 3, 1)), [2027, 2026]);
});

test("nothing typed is nothing read", () => {
  assert.equal(hasReadings(null), false);
  assert.equal(hasReadings(Array(12).fill("")), false);
  assert.deepEqual(readingsByYear({ x: [1], 2026: "no" }), {});
  assert.deepEqual(withReadings({ 2026: ["5"] }, 2026, Array(12).fill("")), {});
  assert.equal(hasReadings({ 2026: ["0"] }), true);
});
