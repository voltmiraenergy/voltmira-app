// lib/offerPrice.test.js: the installer's own price for one offer (2026-12-20). A price typed in the Price step replaces the
// Settings rate for that project only: it is the whole price (the battery included), every screen that recomputes a quote from
// the row gets the same figure, an offer frozen with it keeps it, and the client's offer never lists the labour line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { quote } from "../engine/engine.js";
import { engineBase } from "./engineSettings.js";
import { rowToQuoteInput, offerPriceInput } from "./quoteInput.js";
import { offerQuoteInput } from "./offerInput.js";
import { OPTIONAL_COLUMNS } from "./projectSave.js";

const E = engineBase({});
const ROW = { kw: 6, cons: 5000, price: 0.2, market: "md", batt: true, batt_kwh: 10, loan_monthly: 0 };

test("no price typed: the Settings rate decides, as before", () => {
  assert.deepEqual(offerPriceInput(0), { costOverride: 0 });
  assert.deepEqual(offerPriceInput(null), { costOverride: 0 });
  assert.deepEqual(offerPriceInput("abc"), { costOverride: 0 });
  assert.deepEqual(offerPriceInput(-5), { costOverride: 0 });
  const q = quote(rowToQuoteInput(ROW), E);
  assert.ok(q.e.grossCost > 7300);
});

test("a typed price is the whole price, battery included, rounded to the cent", () => {
  assert.deepEqual(offerPriceInput("7300.456"), { costOverride: 7300.46, bomHasBattery: true });
  const q = quote(rowToQuoteInput({ ...ROW, offer_price: 7300 }), E);
  assert.equal(q.e.grossCost, 7300);
  const rate = quote(rowToQuoteInput(ROW), E);
  assert.ok(q.e.payback < rate.e.payback, "a lower price pays back sooner");
});

test("the power no longer moves an own price", () => {
  const a = quote(rowToQuoteInput({ ...ROW, offer_price: 7300 }), E);
  const b = quote(rowToQuoteInput({ ...ROW, kw: 8, offer_price: 7300 }), E);
  assert.equal(a.e.grossCost, b.e.grossCost);
});

test("an offer frozen with an own price keeps it, without adding the battery twice", () => {
  const snap = { ...rowToQuoteInput({ ...ROW, offer_price: 7300 }), priceIsTotal: true, bom: [] };
  const q = quote(offerQuoteInput(snap, E), E);
  assert.equal(q.e.grossCost, 7300);
});

test("a database without the new column still saves everything else", () => {
  assert.ok(OPTIONAL_COLUMNS.includes("offer_price"));
});
