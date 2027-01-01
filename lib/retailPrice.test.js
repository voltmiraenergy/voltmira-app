import { test } from "node:test";
import assert from "node:assert/strict";
import { FX, MARKETS, RO_RETAIL_RON } from "@voltmira/engine";
import { startingPrice, isOldDefaultPrice, priceUpdate, retailRates } from "./retailPrice.js";
import { quoteFromLead, wishFromNote, consFromBill } from "./leadQuote.js";

const fx = { MDL: 20 };
const date = "2026-12-28";

test("a new Moldovan quote starts at the regulated tariff of the operator of its address, at the day's rate", () => {
  assert.equal(startingPrice("MD", { fx, date }), 0.229);                                             // 4.58 / 20
  assert.equal(startingPrice("MD", { fx, date, address: "str. Independenței 5, Bălți" }), 0.2495);     // 4.99 / 20
  assert.ok(Math.abs(startingPrice("MD", { date }) * FX.MDL - 4.58) < 0.001, "with no rate, the engine's own");
  assert.ok(Math.abs(MARKETS.MD.defaultPrice * FX.MDL - 4.58) < 0.005, "the engine's fallback is the same tariff");
  assert.equal(startingPrice("UA", { fx, date }), MARKETS.UA.defaultPrice);
});

test("a new Romanian quote starts at a household price in lei, at the day's rate; the old 0.21 is recognised as the app's own", () => {
  assert.equal(startingPrice("RO", { fx: { RON: 5.35 } }), 0.23551);                                   // 1.26 / 5.35
  assert.ok(Math.abs(MARKETS.RO.defaultPrice * FX.RON - RO_RETAIL_RON) < 0.005, "the engine's fallback is the same price");
  assert.equal(isOldDefaultPrice("RO", 0.21), true);
  assert.equal(isOldDefaultPrice("MD", 0.21), false);
  const u = priceUpdate({ market: "RO", price: 0.21 }, { fx: { RON: 5.35 } });
  assert.deepEqual([u.oldMdl.toFixed(2), u.newMdl, u.price], ["1.12", 1.26, 0.23551]);
  assert.equal(priceUpdate({ market: "RO", price: 0.25 }, { fx: { RON: 5.35 } }), null);
});

test("the price the app filled in under the old tariff is recognised, a price someone chose is not", () => {
  assert.equal(isOldDefaultPrice("MD", 0.18), true);
  assert.equal(isOldDefaultPrice("MD", "0.18"), true);
  assert.equal(isOldDefaultPrice("MD", 0.19), false);
  assert.equal(isOldDefaultPrice("RO", 0.18), false);
  const u = priceUpdate({ market: "MD", price: 0.18, address: "Chișinău" }, { fx, date });
  assert.deepEqual([u.oldMdl.toFixed(2), u.newMdl, u.price, u.from, u.operator], ["3.60", 4.58, 0.229, "2026-11-27", "premier"]);
  assert.equal(priceUpdate({ market: "MD", price: 0.229 }, { fx, date }), null);
  assert.match(retailRates("premier", { date }).url, /^https:\/\/premierenergy\.md\//);
});

test("a lead's quote carries what the lead said, and never a household nobody mentioned", () => {
  const a = { priceEur: 0.229, perEur: 20 };
  const est = quoteFromLead({ name: "Ion", phone: "+373 69 1", email: "i@x.md", note: "vrea acum", monthly_bill: 1200, estimate: { kw: 6.5, consKwh: 5400 } }, a);
  assert.deepEqual([est.kw, est.cons, est.from, est.client_email], [6.5, 5400, "estimate", "i@x.md"]);
  assert.match(est.notes, /Tel: \+373 69 1\nvrea acum/);
  const note = quoteFromLead({ note: "Vrea 6 kW + baterie, a scris pe Viber." }, a);
  assert.deepEqual([note.kw, note.batt, note.from, note.cons], [6, true, "note", null]);
  const bill = quoteFromLead({ monthly_bill: 1200 }, a);
  assert.equal(bill.cons, Math.round((1200 / 20) * 12 / 0.229));
  assert.equal(bill.from, "bill");
  assert.ok(bill.kw >= 2 && bill.kw <= 4);
  assert.deepEqual([quoteFromLead({ name: "X" }, a).kw, quoteFromLead({ name: "X" }, a).cons, quoteFromLead(null, a).kw], [null, null, null]);
});

test("a size in a note is read in the three languages, and energy is not mistaken for power", () => {
  assert.equal(wishFromNote("хочет 10,5 кВт и аккумулятор 10 кВт·ч").kw, 10.5);
  assert.deepEqual(wishFromNote("battery 10 kWh please"), { kw: null, battery: true, battKwh: 10 });
  assert.equal(wishFromNote("consum 450 kWh pe lună").kw, null);
  assert.equal(wishFromNote("casă de 120 m2, telefon 069122145").kw, null);
  assert.equal(consFromBill("", 0.2, 20), null);
});
