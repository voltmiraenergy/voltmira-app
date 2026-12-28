// The compared versions of an offer have prices of their own (lib/offerOptions.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { quote, defaultEngineSettings } from "@voltmira/engine";
import { optionFigures, optionInput } from "./offerOptions.js";

const E = defaultEngineSettings();
const base = { market: "MD", kw: 5, price: 0.23, cons: 5000, batt: false, battKwh: 0, costOverride: 0 };

test("with the Settings rate, a version costs what its own size and battery cost", () => {
  const [o] = optionFigures(base, [{ kw: 8, battKwh: 10 }], E);
  assert.equal(o.cost, quote({ ...base, kw: 8, batt: true, battKwh: 10 }, E).e.cost);
});

test("with a typed price, a version keeps the same discount and never the same price", () => {
  const rate = quote(base, E).e.grossCost;
  const own = { ...base, costOverride: Math.round(rate * 0.9), bomHasBattery: true };
  const [big, same] = optionFigures(own, [{ kw: 8, battKwh: 10 }, { kw: 5, battKwh: 0 }], E);
  const bigRate = quote({ ...base, kw: 8, batt: true, battKwh: 10 }, E).e.grossCost;
  assert.ok(Math.abs(big.cost - bigRate * 0.9) < 2, `${big.cost} against ${bigRate * 0.9}`);
  assert.equal(same.cost, own.costOverride, "the same system has the typed price");
});

test("an offer already sent keeps the price it showed", () => {
  const own = { ...base, costOverride: 4000, bomHasBattery: true };
  assert.equal(optionInput(own, { kw: 8, battKwh: 10 }, E, { scaled: false }).costOverride, 4000);
});

test("a version with no size is not shown", () => {
  assert.equal(optionFigures(base, [{ kw: 0 }, { kw: "" }, null], E).length, 0);
});
