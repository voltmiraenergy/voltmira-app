// A signed job is billed what the client signed (lib/signedPrice.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { quote, defaultEngineSettings } from "@voltmira/engine";
import { signedCost } from "./signedPrice.js";
import { snapshotEngine } from "./engineSettings.js";
import { offerQuoteInput } from "./offerInput.js";

const row = { market: "MD", kw: 8, price: 0.23, cons: 7000, batt: true, batt_kwh: 10, tariff_mode: "flat", offer_price: null };
const E0 = { ...defaultEngineSettings(), costPerKw: 800, fx: { EUR: 1, MDL: 19.5 } };
const snap = { market: "MD", kw: 8, price: 0.23, cons: 7000, batt: true, battKwh: 10, costOverride: 0, engine: E0 };
// since signing, the workspace raised its price per kW
const co = { engine: { costPerKw: 1100 }, currency: "MDL" };

test("a new price per kW or a move of the euro does not change a signed job", () => {
  const s = signedCost(row, snap, co, "MDL");
  assert.equal(s.fx, 19.5);
  assert.equal(s.costEur, quote(offerQuoteInput(snap), snapshotEngine(snap.engine, co)).e.cost, "the amount in the contract");
  assert.equal(s.costEur, 8 * 800 + 10 * E0.batteryCostPerKwh);
});

test("what the installer changed on the job since is priced at the signed rates", () => {
  assert.equal(signedCost({ ...row, kw: 9 }, snap, co, "MDL").costEur, 9 * 800 + 10 * E0.batteryCostPerKwh);
  assert.equal(signedCost({ ...row, offer_price: 9000 }, snap, co, "MDL").costEur, 9000);
});

test("nothing signed, or no rate kept: the caller works it out from the quote", () => {
  assert.equal(signedCost(row, null, co, "MDL"), null);
  assert.equal(signedCost(row, { ...snap, engine: { costPerKw: 800 } }, co, "MDL"), null);
  assert.equal(signedCost(row, { ...snap, engine: { costPerKw: 800 } }, co, "EUR").fx, 1);
});
