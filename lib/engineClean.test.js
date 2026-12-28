// What Settings may store in companies.engine (lib/engineClean.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanEngine } from "./engineClean.js";
import { engineBase } from "./engineSettings.js";
import { defaultEngineSettings } from "@voltmira/engine";

test("only what the owner set is kept, so a later default reaches the workspace", () => {
  const e = cleanEngine({ costPerKw: 950 });
  assert.deepEqual(e, { costPerKw: 950 });
  assert.equal(engineBase({ engine: e }).mdDayRateMdl, defaultEngineSettings().mdDayRateMdl);
});

test("every number is held to a range, and a cleared or wrong one falls back to the default", () => {
  const e = cleanEngine({ mdDayRateMdl: 0, mdNightRateMdl: 400, financeRatePct: -3, financeTermYears: 0, horizon: "25.6", opexPct: "", costPerKw: "abc", fx: { MDL: 1 }, selfModel: 1 });
  assert.deepEqual(e, { mdDayRateMdl: 0.5, mdNightRateMdl: 30, financeRatePct: 0, financeTermYears: 1, horizon: 26 });
});

test("the three cases stay complete whatever arrives", () => {
  const def = defaultEngineSettings().bands;
  const e = cleanEngine({ bands: { pess: { infl: 99 }, expc: null } });
  assert.deepEqual(Object.keys(e.bands), Object.keys(def));
  assert.equal(e.bands.pess.infl, 25);
  assert.equal(e.bands.pess.ym, def.pess.ym);
  assert.deepEqual(e.bands.opti, def.opti);
  assert.equal("bands" in cleanEngine({ bands: 5 }), false);
});
