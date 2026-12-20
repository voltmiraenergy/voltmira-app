import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessTechnical } from "./assessTechnical.js";
import { addFindingFieldsAll } from "./findingFields.js";
import { goodOffer, ctxOf, F } from "./assessFixtures.testutil.js";

// The equipment is real (VoltMira's register, engine/equipment); the offer around it is the fixture's invented one.
const CLIMATE = { tMinC: -20, tMaxC: 35, period: "2001-2020", db: "NASA POWER (MERRA-2)" };
const kit = ({ panel = ["Jinko Solar", "JKM435N-54HL4R", 435], panels = 12, inverter = ["Deye", "SUN-6K-SG04LP3-EU", 6], pick, layout, battery, scope } = {}) => (r) => {
  r.lines[0] = { ...r.lines[0], maker: panel[0], model: panel[1], description: `${panel[0]} ${panel[1]}`, quantity: F(panels), unitRating: F(panel[2]), ratingUnit: "Wp" };
  r.lines[1] = { ...r.lines[1], maker: inverter[0], model: inverter[1], description: `${inverter[0]} ${inverter[1]}`, unitRating: F(inverter[2]), ratingUnit: "kW", ...(pick ? { registerPick: pick } : {}) };
  if (battery) r.lines[2] = { ...r.lines[2], maker: battery[0], model: battery[1], description: `${battery[0]} ${battery[1]}`, unitRating: F(battery[2]), ratingUnit: "kWh" };
  r.stated.dcKwp = F((panels * panel[2]) / 1000);
  r.stated.acKw = F(inverter[2]);
  if (layout) r.layout = Object.fromEntries(Object.entries(layout).map(([k, v]) => [k, F(v)]));
  if (scope) for (const [k, st] of Object.entries(scope)) r.scope[k] = st === "not_stated" ? { status: "not_stated", source: {} } : { ...r.scope[k], status: st };
};
const run = (opts, over = { climate: CLIMATE }) => {
  const recs = assessTechnical(ctxOf(goodOffer(kit(opts)), over));
  assert.deepEqual(validateRecords(recs), [], "every record is sound");
  return Object.fromEntries(addFindingFieldsAll(recs).map((r) => [r.id, r]));
};

test("an exact register match: the maker's values, graded datasheet, checked input by input, nothing typed", () => {
  const r = run({ layout: { modulesPerString: 12, strings: 1, mpptsUsed: 1 } });
  const voc = r["tech.string.voc_cold"];
  assert.equal(voc.outcome, "ok");
  assert.ok(voc.inputs.filter((i) => i.name.startsWith("module.") || i.name.startsWith("inverter.")).every((i) => i.grade === "datasheet" && i.basis === "register"));
  assert.ok(voc.assumptions.some((n) => n.code === "as_register_values"));
  assert.ok(!voc.assumptions.some((n) => n.code === "as_typed_values"), "nothing was typed");
  // the module is made in 1000 V and 1500 V versions: the lower is the module's limit, Deye's 800 V is lower still
  assert.equal(voc.result.limitingName, "inverter");
  assert.equal(voc.result.limitV, 800);
  // one string on tracker 1: 13.8 A of 17 A; 13.35 A against its 13 A operating maximum is a question
  assert.deepEqual(r["tech.string.isc"].result.perTracker, [{ input: 1, strings: 1, totalA: 13.8, limitA: 17 }]);
  assert.equal(r["tech.string.imp"].outcome, "attention");
  assert.equal(r["tech.mppt_count"].code, "mppt_count_ok");
  assert.equal(r["tech.string.layout_count"].code, "layout_count_ok");
  assert.ok(r["tech.string.layout_count"].assumptions.some((n) => n.code === "as_layout_from_offer"));
  // the AC side: computed beside the maker's maximum
  assert.deepEqual([r["tech.ac"].result.computedA, r["tech.ac"].result.makerMaxA, r["tech.ac"].status], [8.7, 9.6, "stated"]);
});

test("too many panels in a string: red at the coldest temperature recorded here, on the maker's values; critical and for an engineer", () => {
  const r = run({ panels: 19, layout: { modulesPerString: 19, strings: 1, mpptsUsed: 1 } });
  const voc = r["tech.string.voc_cold"];
  assert.equal(voc.outcome, "problem");
  assert.equal(voc.status, "estimated", "a recorded temperature is public data, not the installer's design temperature");
  assert.deepEqual(voc.result.values, [827.7, 800]);
  assert.equal(voc.severity, "critical");
  assert.equal(voc.review, true);
  assert.ok(voc.questions.some((q) => q.code === "q_design_temps"));
});

test("a model the person confirmed (not named exactly): the same values, but a red becomes a question and says why", () => {
  const r = run({ panels: 19, inverter: ["Deye", "SUN-6K-SG04LP3", 6], pick: "SUN-6K-SG04LP3-EU", layout: { modulesPerString: 19, strings: 1, mpptsUsed: 1 } });
  const voc = r["tech.string.voc_cold"];
  assert.equal(voc.outcome, "attention");
  assert.ok(voc.inputs.some((i) => i.basis === "register_confirmed" && i.grade === "user_entered"));
  assert.ok(voc.assumptions.some((n) => n.code === "as_confirmed_model"));
  // without the pick, the inverter is not in the register: the checks that need it say so
  const unpicked = run({ panels: 19, inverter: ["Deye", "SUN-6K-SG04LP3", 6], layout: { modulesPerString: 19, strings: 1, mpptsUsed: 1 } });
  assert.equal(unpicked["tech.string.voc_cold"].status, "incomplete");
  assert.ok(unpicked["tech.string.voc_cold"].missing.some((m) => m.item === "inverter.maxDcV"));
});

test("more inputs used than the inverter has: a contradiction between the offer and the datasheet", () => {
  const r = run({ layout: { modulesPerString: 4, strings: 3, mpptsUsed: 3 } });
  const m = r["tech.mppt_count"];
  assert.equal(m.code, "mppt_count_over");
  assert.equal(m.status, "incompatible");
  assert.deepEqual(m.result.values, [3, 2]);
  assert.equal(m.severity, "critical");
});

test("a register caveat turns a red into a question: Huawei's input current depends on the hardware version", () => {
  const r = run({ inverter: ["Huawei", "SUN2000-6KTL-M1", 6], layout: { modulesPerString: 6, strings: 2, mpptsUsed: 1 } });
  const isc = r["tech.string.isc"];
  // two strings on one 19.5 A input: 27.6 A
  assert.equal(isc.result.totalA, 27.6);
  assert.equal(isc.outcome, "attention");
  assert.ok(isc.limitations.some((n) => n.code === "cav_current_hardware_version"));
});

test("the offer does not say how the panels are wired: the search says whether any wiring passes, and the waiting checks are not listed", () => {
  const r = run({ panels: 20, inverter: ["Deye", "SUN-10K-SG04LP3-EU", 10] });
  const s = r["tech.string.search"];
  assert.equal(s.code, "layout_search_found");
  assert.equal(s.outcome, "ok");
  assert.deepEqual(s.result.layouts[0], [{ input: 1, n: 10, strings: 2 }]);
  assert.ok(s.questions.some((q) => q.code === "q_string_layout"));
  assert.equal(r["tech.string.voc_cold"], undefined, "waiting only for the layout, answered by the search");
  const few = run({ panels: 6 });
  assert.equal(few["tech.string.search"].code, "layout_search_none");
  assert.equal(few["tech.string.search"].outcome, "attention");
});

test("the battery: on the maker's own list of inverters, or not; never a red finding", () => {
  const listed = run({ inverter: ["Huawei", "SUN2000-6KTL-M1", 6], battery: ["Huawei", "LUNA2000-10-S0", 10] });
  assert.equal(listed["tech.battery_link"].code, "battery_link_listed");
  assert.equal(listed["tech.battery_link"].outcome, "ok");
  assert.ok(listed["tech.battery_link"].limitations.some((n) => n.code === "cav_compatibility_ask_engineer"));
  const not = run({ battery: ["Huawei", "LUNA2000-10-S0", 10] });
  assert.equal(not["tech.battery_link"].code, "battery_link_not_listed");
  assert.equal(not["tech.battery_link"].outcome, "attention");
  assert.ok(not["tech.battery_link"].questions.some((q) => q.code === "q_compat_statement"));
  // a battery the register does not hold: nothing computable, as before
  assert.equal(run({})["tech.battery_link"].code, "battery_link_unknown");
});

test("protection in three states, said only when something is not in the offer", () => {
  assert.equal(run({})["tech.protection"], undefined, "everything listed: the scope check already says so");
  const r = run({ scope: { dc_protection: "not_stated", earthing: "excluded" } });
  const p = r["tech.protection"];
  assert.deepEqual([p.result.notShown, p.result.excluded, p.result.included], [["dc_protection"], ["earthing"], ["ac_protection"]]);
  assert.equal(p.outcome, "attention");
  assert.deepEqual(p.questions.map((q) => q.code), ["q_protections", "q_earthing"]);
});

test("a datasheet the person added: its values, with the coefficient in mV/K converted with its own Voc", () => {
  const sheet = (r) => {
    kit({ panel: ["Exemplu Solar", "ES-430", 430], layout: { modulesPerString: 12, strings: 1, mpptsUsed: 1 } })(r);
    r.datasheets = [{ doc: "D2", kind: "module", maker: "Exemplu Solar", model: "ES-430", models: ["ES-430"], values: { pmaxW: F(430), vocV: F(40), vmpV: F(33), iscA: F(13.6), impA: F(13), tcVoc: F(-100), tcPmax: F(-0.3), noctC: F(45) }, units: { tcVoc: "mV/K", tcPmax: "%/K" } }];
  };
  const recs = assessTechnical(ctxOf(goodOffer(sheet), { climate: CLIMATE }));
  assert.deepEqual(validateRecords(recs), []);
  const voc = recs.find((x) => x.id === "tech.string.voc_cold");
  const tcIn = voc.inputs.find((i) => i.name === "module.tcVocPct");
  assert.equal(tcIn.value, -0.25, "-100 mV/K on a 40 V module is -0.25 %/K");
  assert.equal(tcIn.basis, "sheet");
  assert.equal(tcIn.grade, "datasheet", "printed on the sheet and confirmed");
  assert.ok(voc.assumptions.some((n) => n.code === "as_sheet_values"));
});
