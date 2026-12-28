// A won job keeps the price its client agreed to in every list (lib/agreedFigures.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { quote, defaultEngineSettings } from "@voltmira/engine";
import { agreedEngines, rowFigures } from "./agreedFigures.js";
import { rowToQuoteInput } from "./quoteInput.js";

const row = { id: "a", market: "MD", kw: 8, price: 0.23, cons: 7000, batt: false, tariff_mode: "flat" };
const today = { ...defaultEngineSettings(), costPerKw: 1100, fx: { EUR: 1, MDL: 20 } };
const frozen = { ...defaultEngineSettings(), costPerKw: 800, fx: { EUR: 1, MDL: 19 } };
const sb = (rows, fail = false) => ({ from: () => ({ select: async () => { if (fail) throw new Error("down"); return { data: rows }; } }) });

test("a won job is worth what was agreed, in the currency it was agreed in", async () => {
  const map = await agreedEngines(sb([{ project_id: "a", accepted_at: null, engine: frozen }]), {});
  const q = rowFigures({ ...row, status: "won" }, today, map, "MDL");
  assert.ok(Math.abs(q.grossCost * 20 - 8 * 800 * 19) < 1e-6, "the lei of the offer at today's rate");
});

test("a quote still open follows today's settings", async () => {
  const map = await agreedEngines(sb([{ project_id: "a", engine: frozen }]), {});
  for (const status of ["draft", "sent", "lost"]) assert.equal(rowFigures({ ...row, status }, today, map, "MDL").grossCost, quote(rowToQuoteInput(row, today), today).e.grossCost);
  assert.equal(rowFigures({ ...row, id: "b", status: "won" }, today, map, "MDL").grossCost, 8800, "won with no offer kept: today's settings");
});

test("the signed offer wins over another; a read that fails leaves the figures of the day", async () => {
  const other = { ...frozen, costPerKw: 700 };
  const map = await agreedEngines(sb([{ project_id: "a", accepted_at: "2026-10-01", engine: frozen }, { project_id: "a", accepted_at: null, engine: other }]), {});
  assert.equal(map.get("a").costPerKw, 800);
  assert.equal((await agreedEngines(sb([], true), {})).size, 0);
});
