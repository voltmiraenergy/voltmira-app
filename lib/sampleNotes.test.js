import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE_NOTES, sampleNote } from "./sampleNotes.js";

test("every example note is written in all four languages", () => {
  for (const [k, v] of Object.entries(SAMPLE_NOTES)) for (const l of ["ro", "en", "ru", "uk"]) assert.ok(v[l], `${k} ${l}`);
});
test("the workspace's language decides, Romanian fills a gap", () => {
  assert.match(sampleNote("spring", "en"), /Cold call/);
  assert.match(sampleNote("spring", "de"), /Apel la rece/);
  assert.equal(sampleNote("nothing", "ro"), "");
});
