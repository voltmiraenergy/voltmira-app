import { test } from "node:test";
import assert from "node:assert/strict";
import { quote, defaultEngineSettings } from "@voltmira/engine";
import { engineBase } from "./engineSettings.js";
import { rowToQuoteInput } from "./quoteInput.js";
import { jobCost, jobPrice, jobYield, jobSim, kwhValue } from "./studioJob.js";

const E = { ...engineBase({ engine: { costPerKw: 900 } }), fx: { MDL: 20, RON: 5.2, UAH: 50 } };
const job = { id: "j", name: "Rusu", address: "Chișinău", market: "MD", kw: 8, cons: 6000, price: 0.185, batteryKwh: 10 };

test("a job costs what the same quote costs in this workspace", () => {
  const row = { market: "MD", kw: 8, price: jobPrice(job, { engine: E }), cons: 6000, batt: true, batt_kwh: 10, address: "Chișinău", yield_per_kwp: 1250 };
  assert.ok(Math.abs(jobCost(job, { engine: E }) - quote(rowToQuoteInput(row, E), E).e.grossCost) < 0.01);
  assert.notEqual(Math.round(jobCost(job, { engine: E })), Math.round(jobCost(job, { engine: defaultEngineSettings() })));
});

test("a linked job takes the quote's price and yield", () => {
  const ws = { engine: E, quotes: { p1: { cost: 7777, yield: 1180 } } };
  assert.equal(jobCost({ ...job, projectId: "p1" }, ws), 7777);
  assert.equal(jobYield({ ...job, projectId: "p1", roofFactor: 0.5 }, ws), 1180);
  assert.equal(jobYield({ ...job, roofFactor: 0.8 }, ws), 1000);
});

test("the price the Workshop filled in before is the tariff in force, a typed one stays", () => {
  assert.ok(Math.abs(jobPrice(job, { engine: E }) * 20 - 4.58) < 0.01);
  assert.equal(jobPrice({ ...job, price: 0.3 }, { engine: E }), 0.3);
  assert.ok(jobPrice({ ...job, market: "UA", price: 0.21 }, { engine: E }) < 0.1);
});

test("no battery is no battery, and a kWh is worth between the buy-back price and the tariff", () => {
  const dry = { ...job, batteryKwh: 0 };
  assert.ok(jobCost(dry, { engine: E }) < jobCost(job, { engine: E }));
  const v = kwhValue(dry, { engine: E });
  assert.ok(v > 0.1 && v < jobPrice(dry, { engine: E }) + 1e-9, String(v));
  assert.ok(jobSim(dry, { engine: E }).payback > 0);
});
