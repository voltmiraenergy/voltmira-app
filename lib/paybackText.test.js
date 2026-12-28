import { test } from "node:test";
import assert from "node:assert/strict";
import { paybackText } from "./paybackText.js";

const plain = (s) => s.replace(/\u00a0/g, " ");

test("how soon an offer pays back, in each language's own way of writing a number of years", () => {
  assert.equal(plain(paybackText(9.34, 25, "ro")), "9,3 ani");
  assert.equal(plain(paybackText(9.34, 25, "en")), "9.3 yrs");
  assert.equal(plain(paybackText(9.34, 25, "ru")), "9,3 года");
});

test("later than the years the offer counts, and nothing to pay back", () => {
  for (const late of [null, undefined, 25, 31.2]) assert.equal(plain(paybackText(late, 25, "ro")), "25+ ani");
  assert.equal(plain(paybackText(null, 20, "ru")), "20+ лет");
  assert.ok(!/\d/.test(paybackText(0, 25, "ro")));
});

test("the number and its unit never part at the end of a line", () => {
  for (const v of [9.3, null]) for (const l of ["ro", "en", "ru"]) assert.ok(!/ /.test(paybackText(v, 25, l)), `${v} ${l}`);
});
