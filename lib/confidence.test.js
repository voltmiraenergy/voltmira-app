import { test } from "node:test";
import assert from "node:assert/strict";
import { analysisConfidence } from "./confidence.js";

test("a bare address is insufficient evidence, one bill and a street make it low", () => {
  assert.equal(analysisConfidence({}).level, "insufficient");
  assert.equal(analysisConfidence({ bills: 1, place: "street" }).level, "low");
});

test("a year of bills, the roof direction and a precise place make it moderate, never high without measured data", () => {
  const f = { bills: 12, orientationKnown: true, place: "house", tariffSpecific: true };
  const c = analysisConfidence(f);
  assert.equal(c.level, "moderate");
  // hourly data and verified equipment are what the last step needs, and the answer says so
  assert.ok(c.improve.includes("hourly") && c.improve.includes("equipment"));
});

test("high needs measured consumption and verified equipment on top of the rest", () => {
  const c = analysisConfidence({ bills: 12, hourly: true, orientationKnown: true, place: "house", equipmentVerified: true, tariffSpecific: true, offerItems: 6 });
  assert.equal(c.level, "high");
  assert.deepEqual(c.improve, []);
});

test("it names what is missing, and never returns a percentage", () => {
  const c = analysisConfidence({ bills: 3 });
  assert.ok(c.improve.includes("bills_12") && c.improve.includes("orientation"));
  assert.ok(["insufficient", "low", "moderate", "high"].includes(c.level));
  assert.equal(typeof c.level, "string");
});

test("an offer with six of six items counts for more than one with three", () => {
  const base = { bills: 1, place: "street", orientationKnown: true };
  const a = analysisConfidence({ ...base, offerItems: 3 }), b = analysisConfidence({ ...base, offerItems: 6 });
  assert.ok(b.points > a.points);
});

test("the level says what it rests on: how many bills, and whether the profile is measured or estimated", () => {
  assert.deepEqual(analysisConfidence({}).basis, ["bills_none", "profile_estimated"]);
  assert.deepEqual(analysisConfidence({ billMonths: 1 }).basis, ["bills_one", "profile_estimated"]);
  assert.deepEqual(analysisConfidence({ billMonths: 5 }).basis, ["bills_some", "profile_estimated"]);
  assert.deepEqual(analysisConfidence({ billMonths: 12 }).basis, ["bills_year", "profile_measured"]);
  assert.equal(analysisConfidence({ billMonths: 5 }).billMonths, 5);
  assert.deepEqual(analysisConfidence({ billMonths: 12, profile: "estimated" }).basis, ["bills_year", "profile_estimated"], "twelve months with gaps stay an estimate");
  assert.deepEqual(analysisConfidence({ bills: 1 }).basis, ["bills_one", "profile_estimated"], "a count alone still works");
});

test("real bills count by the months they cover, and a year of them is worth more than one", () => {
  const base = { place: "street", orientationKnown: true };
  assert.ok(analysisConfidence({ ...base, billMonths: 12, profile: "measured" }).points > analysisConfidence({ ...base, billMonths: 1 }).points);
  assert.equal(analysisConfidence({ ...base, billMonths: 12, profile: "measured", tariffSpecific: true }).level, "moderate");
});
