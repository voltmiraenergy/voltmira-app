import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessEnergy } from "./assessEnergy.js";
import { goodOffer, ctxOf, F, U, SUN } from "./assessFixtures.testutil.js";

const run = (mutate, over) => assessEnergy(ctxOf(goodOffer(mutate), over));
const by = (recs) => Object.fromEntries(recs.map((r) => [r.id, r]));

test("a claim inside the planning band for this roof is supported; the band is PVGIS times 0.92 to 1.08", () => {
  const r = run();
  assert.deepEqual(validateRecords(r), []);
  const p = by(r)["energy.production"];
  assert.equal(p.status, "estimated", "a model of the sun, never measured");
  assert.equal(p.code, "prod_in_range");
  assert.equal(p.outcome, "ok");
  assert.equal(p.result.expectedKwh, 8514, "6.6 kWp x 1,290 kWh/kWp");
  assert.deepEqual(p.result.range, [7833, 9195]);
  assert.equal(p.result.vsExpectedPct, -3);
  assert.equal(p.result.claimedSpecificYield, 1258, "8,300 kWh over 6.6 kWp");
  assert.ok(p.inputs.some((i) => i.name === "PVGIS yield for this roof" && i.grade === "public_data"));
  assert.ok(p.inputs.some((i) => i.name === "planning band" && i.grade === "assumption"));
  assert.ok(p.assumptions.some((a) => a.code === "as_planning_band" && a.params.low === 0.92 && a.params.high === 1.08));
  assert.ok(p.limitations.some((l) => l.code === "no_shading_model"));
  assert.match(p.sources[0].name, /PVGIS/);
});

test("a claim above the band needs a clarification, far above it is a potential issue, below it is cautious but asked about", () => {
  const code = (kwh) => by(run((o) => { o.claims.annualKwh = F(kwh); }))["energy.production"];
  assert.deepEqual([code(7000).code, code(7000).outcome], ["prod_in_range", "ok"], "low in the band");
  assert.deepEqual([code(9500).code, code(9500).outcome], ["prod_above", "attention"]);
  assert.deepEqual(code(9500).questions, [{ code: "q_prod_basis", params: { claimed: 9500, low: 7833, high: 9195 } }]);
  assert.deepEqual([code(10500).code, code(10500).outcome], ["prod_far_above", "attention"], "more than 10 % over the top of the band is a stronger request, never a red verdict: the band is a planning assumption");
  assert.deepEqual([code(6000).code, code(6000).outcome], ["prod_below", "attention"], "more than 15 % under the bottom");
  const none = by(run((o) => { o.claims.annualKwh = F(null); }))["energy.production"];
  assert.deepEqual([none.code, none.outcome], ["prod_no_claim", "attention"]);
  assert.equal(none.result.expectedKwh, 8514, "the expected production is still shown");
  assert.deepEqual(none.questions, [{ code: "q_prod_missing" }]);
});

test("the roof direction and tilt are an assumption unless the person gave them", () => {
  const given = by(run())["energy.production"];
  assert.ok(!given.assumptions.some((a) => a.code === "as_orientation_default"));
  const guessed = by(run(null, { sun: { ...SUN, orientationGiven: false } }))["energy.production"];
  assert.deepEqual(guessed.assumptions.find((a) => a.code === "as_orientation_default").params, { angle: 35, aspect: 0 });
});

test("without the sun or the size the production cannot be judged, and the record says what is missing", () => {
  const noSun = by(run(null, { sun: null }));
  assert.equal(noSun["energy.production"].status, "incomplete");
  assert.deepEqual(noSun["energy.production"].missing.map((m) => m.item), ["site_address"]);
  assert.equal(noSun["energy.sizing"].status, "incomplete");
  const noSize = by(run((o) => { o.stated.dcKwp = F(null); o.lines = o.lines.filter((l) => l.category !== "panel"); }));
  assert.equal(noSize["energy.production"].status, "incomplete");
  assert.deepEqual(noSize["energy.production"].missing.map((m) => m.item), ["dc_capacity"]);
  assert.deepEqual(noSize["energy.production"].questions, [{ code: "q_equipment" }]);
  assert.equal(noSize["energy.dcac"], undefined, "no DC/AC without a DC size");
  // the size can come from the lines when the proposal states none
  const fromLines = by(run((o) => { o.stated.dcKwp = F(null); }))["energy.production"];
  assert.equal(fromLines.result.kwp, 6.6);
  assert.equal(fromLines.result.kwpSource, "lines");
  assert.equal(fromLines.status, "estimated");
});

test("a size typed by the person is still an estimate, and its grade is on the record", () => {
  const typed = by(run((o) => { o.stated.dcKwp = U(6.6); }))["energy.production"];
  assert.equal(typed.status, "estimated");
  assert.ok(typed.inputs.some((i) => i.grade === "user_entered"));
});

test("production against the year's use: over is a question, small is not, and without the use it is incomplete", () => {
  const sizing = (kwh) => by(run(null, { use: { kwhYear: kwh } }))["energy.sizing"];
  assert.deepEqual([sizing(7000).code, sizing(7000).outcome, sizing(7000).result.coveragePct], ["size_over", "attention", 122]);
  assert.deepEqual(sizing(7000).questions, [{ code: "q_size_over", params: { coveragePct: 122 } }]);
  assert.deepEqual([sizing(20000).code, sizing(20000).outcome], ["size_ok", "ok"]);
  assert.deepEqual([sizing(30000).code, sizing(30000).outcome], ["size_small", "ok"], "small for the use is fine if the roof or the budget limits it");
  assert.equal(sizing(null).status, "incomplete");
  assert.deepEqual(sizing(null).missing.map((m) => m.item), ["annual_use"]);
  const s = sizing(7000);
  assert.ok(s.inputs.some((i) => i.name === "annual use" && i.grade === "user_entered"));
  assert.ok(s.assumptions.some((a) => a.code === "as_flat_use"));
  assert.ok(!by(run(null, { use: { kwhYear: 7000, monthly: Array(12).fill(583) } }))["energy.sizing"].assumptions.some((a) => a.code === "as_flat_use"), "measured months need no flat-use assumption");
  assert.ok(s.limitations.some((l) => l.code === "no_hourly_data"));
});

test("DC to AC is a stated fact about the proposal; a high ratio is a question", () => {
  const ok = by(run())["energy.dcac"];
  assert.deepEqual([ok.status, ok.code, ok.outcome, ok.result.ratio], ["validated", "dcac_ok", "ok", 1.1]);
  const high = by(run((o) => { o.stated.acKw = F(3); o.lines[1].unitRating = F(3); }))["energy.dcac"];
  assert.deepEqual([high.code, high.outcome, high.result.ratio], ["dcac_high", "attention", 2.2]);
  assert.deepEqual(high.questions, [{ code: "q_dcac", params: { ratio: 2.2 } }]);
  const low = by(run((o) => { o.stated.acKw = F(8); o.lines[1].unitRating = F(8); }))["energy.dcac"];
  assert.deepEqual([low.code, low.outcome], ["dcac_low", "ok"]);
});

test("the energy lost above the inverter's rating comes from PVGIS's hourly curve, only when it is there", () => {
  const curve = { ratios: [0.6, 0.8, 1.0], lostPct: [8, 2, 0] };
  const small = by(run(null, { clipping: curve }))["energy.clipping"];
  assert.deepEqual([small.status, small.code, small.outcome, small.result.lossPct], ["estimated", "clip_small", "ok", 0.9], "6 kW on 6.6 kWp is 0.91 kW per kWp");
  const notable = by(run((o) => { o.stated.acKw = F(4); o.lines[1].unitRating = F(4); }, { clipping: curve }))["energy.clipping"];
  assert.deepEqual([notable.code, notable.outcome], ["clip_notable", "attention"]);
  assert.ok(notable.result.lossPct > 5);
  const none = by(run((o) => { o.stated.acKw = F(8); o.lines[1].unitRating = F(8); }, { clipping: curve }))["energy.clipping"];
  assert.deepEqual([none.code, none.outcome, none.result.lossPct], ["clip_none", "ok", 0], "an inverter bigger than the array cuts nothing off");
  assert.equal(by(run())["energy.clipping"], undefined, "no curve, no claim about clipping");
  assert.deepEqual(validateRecords(run((o) => { o.stated.acKw = F(4); o.lines[1].unitRating = F(4); }, { clipping: curve })), []);
});
