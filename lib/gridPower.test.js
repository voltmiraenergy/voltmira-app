import { test } from "node:test";
import assert from "node:assert/strict";
import { powerIssues, productionPower, PROSUMER_FORM_MAX_KW } from "./gridPower.js";

test("installed power may not pass the contracted power, the household ceiling or the form's 200 kW", () => {
  assert.deepEqual(powerIssues({ installedKw: 8, contractedKw: 10, ceilingKw: 10.8, kind: "person" }), { blocks: [], warns: [] });
  assert.deepEqual(powerIssues({ installedKw: 12, contractedKw: 10, ceilingKw: 10.8, kind: "person" }).blocks, ["over_contracted", "over_household_ceiling"]);
  // a company is not held to the household ceiling
  assert.deepEqual(powerIssues({ installedKw: 12, contractedKw: 15, ceilingKw: 10.8, kind: "company" }).blocks, []);
  assert.deepEqual(powerIssues({ installedKw: PROSUMER_FORM_MAX_KW + 1, contractedKw: 500, kind: "company" }).blocks, ["over_form_max"]);
  // exactly equal passes
  assert.deepEqual(powerIssues({ installedKw: 10, contractedKw: 10 }).blocks, []);
});

test("a contracted power not entered is a word of warning, not a stop", () => {
  assert.deepEqual(powerIssues({ installedKw: 8 }), { blocks: [], warns: ["contracted_missing"] });
});

test("the production power is the inverters' AC power when the BOM names one, else the system size", () => {
  assert.deepEqual(productionPower({ kw: 6, bom: [] }), { kw: 6, fromInverter: false, dcKw: 6, phases: null });
  const p = productionPower({ kw: 12, bom: [{ kind: "inverter", brand: "Huawei", model: "SUN2000-10KTL-M1", qty: 1 }] });
  assert.equal(p.dcKw, 12);
  if (p.fromInverter) assert.ok(p.kw > 0 && p.kw <= 12);
});

test("two inverters of different models: the application states the power of both; one the register does not hold leaves the system size", () => {
  const inv = (model, qty = 1, brand = "Deye") => ({ kind: "inverter", brand, model, qty });
  const both = productionPower({ kw: 24, bom: [inv("SUN-12K-SG04LP3-EU"), inv("SUN-10K-SG04LP3-EU")] });
  assert.deepEqual([both.kw, both.fromInverter, both.phases], [22, true, 3], "it stated 12 kW until December 2026");
  assert.equal(productionPower({ kw: 36, bom: [inv("SUN-12K-SG04LP3-EU", 2), inv("SUN-10K-SG04LP3-EU")] }).kw, 34);
  const one = productionPower({ kw: 24, bom: [inv("SUN-12K-SG04LP3-EU"), inv("Fără model", 1, "Altul")] });
  assert.deepEqual([one.kw, one.fromInverter], [24, false]);
});
