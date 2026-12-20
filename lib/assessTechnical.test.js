import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessTechnical } from "./assessTechnical.js";
import { goodOffer, ctxOf, F } from "./assessFixtures.testutil.js";

// the electrical values are the test's own invention (a 550 W-class module, a 6 kW hybrid inverter), not any maker's data
const MODULE = { voc: 49.5, vmp: 41.5, isc: 13.9, imp: 13.25, tcVocPct: -0.27, tcVmpPct: -0.34, tcPmaxPct: -0.35, noct: 44, maxSystemV: 1500 };
const INVERTER = { maxDcV: 600, mpptMinV: 125, mpptMaxV: 550, maxInputA: 16, maxIscA: 20, maxDcKw: 9.6 };
const LAYOUT = { modulesPerString: 6, stringsPerMppt: 1, mpptsUsed: 2 };
const tech = (o = {}) => ({ module: MODULE, inverter: INVERTER, layout: LAYOUT, design: { coldC: -10, hotCellC: 70 }, ...o });
const run = (t, mutate, over) => assessTechnical(ctxOf(goodOffer(mutate), { tech: t, ...over }));
const by = (recs) => Object.fromEntries(recs.map((r) => [r.id, r]));

test("with no technical values entered there is one honest record, and it names everything that is missing", () => {
  const r = run(null);
  assert.deepEqual(validateRecords(r), []);
  const m = by(r);
  assert.deepEqual(Object.keys(m).sort(), ["evidence.documentation", "tech.battery_link", "tech.string"]);
  assert.equal(m["evidence.documentation"].code, "docs_none", "no datasheet for any part: the papers say so, as a question");
  const s = m["tech.string"];
  assert.equal(s.status, "incomplete");
  assert.equal(s.code, "string_not_checked");
  assert.ok(s.missing.some((x) => x.item === "module.voc" && x.where === "datasheet"));
  assert.ok(s.missing.some((x) => x.item === "layout.modulesPerString" && x.where === "installer"));
  assert.deepEqual(s.questions.map((q) => q.code), ["q_tech_params", "q_string_layout", "q_datasheets"]);
  assert.ok(s.limitations.some((l) => l.code === "screening_only"));
  assert.equal(by(run({ module: {}, inverter: {}, layout: {}, design: {} }))["tech.string"].code, "string_not_checked", "empty blocks are no entry");
});

test("typed values give estimates, never validations, and every input says it was typed", () => {
  const r = run(tech());
  assert.deepEqual(validateRecords(r), []);
  const m = by(r);
  for (const id of ["voc_cold", "vmp_hot", "vmp_cold", "isc", "imp", "dc_power"]) {
    const rec = m[`tech.string.${id}`];
    assert.equal(rec.status, "estimated", id);
    assert.equal(rec.level, "screening", id);
    assert.ok(rec.inputs.every((i) => i.grade === "user_entered" || i.grade === "proposal"), id);
    assert.ok(rec.limitations.some((l) => l.code === "screening_only"), id);
    assert.ok(rec.assumptions.some((a) => a.code === "as_typed_values"), id);
  }
  assert.deepEqual(["voc_cold", "vmp_hot", "vmp_cold", "isc", "imp", "dc_power"].map((id) => m[`tech.string.${id}`].outcome), ["ok", "ok", "ok", "ok", "ok", "ok"]);
  assert.equal(m["tech.string.voc_cold"].result.atDesign.volts, 325.1);
  assert.equal(m["tech.string.layout_count"].code, "layout_count_ok", "6 x 1 x 2 modules are the 12 panels the offer lists");
  assert.ok(m["tech.string.voc_cold"].limitations.some((l) => l.code === "design_temp_governs"));
  assert.ok(m["tech.string.isc"].limitations.some((l) => l.code === "no_irradiance_factor"));
});

test("a limit shown as exceeded only by typed values is an estimate with outcome problem and the plain words about it", () => {
  const r = by(run(tech({ layout: { modulesPerString: 12, stringsPerMppt: 1, mpptsUsed: 1 } })));
  const voc = r["tech.string.voc_cold"];
  assert.equal(voc.status, "estimated", "typed values cannot make an incompatibility");
  assert.equal(voc.outcome, "problem");
  assert.ok(voc.limitations.some((l) => l.code === "capped_incompatible_typed"), "based on values you typed: check them against the datasheet");
  assert.deepEqual(voc.result.values, [650.1, 600], "both numbers are shown");
  assert.deepEqual(voc.questions.map((q) => q.code), ["q_string_layout"]);
  assert.ok(voc.assumptions.some((a) => a.code === "as_unchecked_values"));
  const cur = by(run(tech({ layout: { modulesPerString: 6, stringsPerMppt: 2, mpptsUsed: 1 } })));
  assert.equal(cur["tech.string.isc"].outcome, "problem");
  assert.deepEqual(cur["tech.string.isc"].result.values, [27.8, 20]);
  assert.ok(cur["tech.string.isc"].questions.some((q) => q.code === "q_current_factors"));
});

test("without a design temperature the voltage checks show their margin, ask which temperature was used, and stay attention", () => {
  const r = by(run(tech({ design: {} })));
  for (const id of ["voc_cold", "vmp_hot", "vmp_cold"]) {
    const rec = r[`tech.string.${id}`];
    assert.equal(rec.outcome, "attention", id);
    assert.ok(rec.assumptions.some((a) => a.code === "no_design_temp"), id);
    assert.ok(rec.questions.some((q) => q.code === "q_design_temps"), id);
    assert.equal(rec.result.designGiven, false);
    assert.equal(typeof rec.result.marginTempC, "number", id + ": the margin is still given");
  }
  assert.ok(r["tech.string.voc_cold"].result.ladder.length > 0);
});

test("without the installer's temperatures, the site's recorded ones stand in, labelled as public data and cited", () => {
  const climate = { tMinC: -23.4, tMaxC: 37.1, period: "2001-2020", db: "NASA POWER (MERRA-2)" };
  const r = by(run(tech({ design: {} }), null, { climate }));
  assert.deepEqual(validateRecords(Object.values(r)), []);
  const voc = r["tech.string.voc_cold"];
  assert.deepEqual(voc.result.context, { coldMinC: -23.4 });
  assert.equal(voc.result.tempSource, "recorded");
  assert.equal(voc.result.atDesign.tempC, -23.4);
  // 6 x 49.5 V reaches 600 V only far below -33.4 C: fine, with the 10 K margin below the recorded cold
  assert.equal(voc.outcome, "ok");
  assert.ok(voc.inputs.some((i) => i.name === "recorded coldest temperature" && i.grade === "public_data" && i.value === -23.4));
  assert.ok(voc.assumptions.some((n) => n.code === "design_temp_recorded" && n.params.margin === 10));
  assert.match(voc.sources[0].name, /NASA POWER/);
  // the hot cell temperature is modelled from the hottest recorded air and the module's NOCT: 37.1 + (44 - 20) x 1.25 = 67.1 C
  const hot = r["tech.string.vmp_hot"];
  assert.equal(hot.result.atDesign.tempC, 67.1);
  assert.ok(hot.assumptions.some((n) => n.code === "hot_cell_modelled"));
  assert.ok(hot.inputs.some((i) => i.name === "NOCT model at full sun" && i.basis === "method"));
  // the installer's own temperature, when given, governs
  const inst = by(run(tech(), null, { climate }));
  assert.equal(inst["tech.string.voc_cold"].result.tempSource, "installer");
});

test("over the limit at the recorded cold is red on the offer's and the maker's values; a modelled hot cell never is", () => {
  const climate = { tMinC: -23.4, tMaxC: 37.1, period: "2001-2020", db: "NASA POWER (MERRA-2)" };
  // typed values (an older client): the red stays, worded as resting on typed values
  const long = by(run(tech({ layout: { modulesPerString: 12, stringsPerMppt: 1, mpptsUsed: 1 }, design: {} }), null, { climate }));
  assert.equal(long["tech.string.voc_cold"].outcome, "problem");
  assert.equal(long["tech.string.voc_cold"].status, "estimated");
  const short = by(run(tech({ layout: { modulesPerString: 3, stringsPerMppt: 1, mpptsUsed: 1 }, design: {} }), null, { climate }));
  assert.equal(short["tech.string.vmp_hot"].outcome, "attention", "3 x 41.5 V hot is under 125 V, on a modelled temperature");
});

test("a missing parameter makes that check incomplete, names it with who can supply it, and leaves the others alone", () => {
  // no Vmp coefficient: the power coefficient stands in, said as an approximation of the method, and it can never make a red finding
  const approx = by(run(tech({ module: { ...MODULE, tcVmpPct: undefined } })));
  assert.equal(approx["tech.string.vmp_hot"].status, "estimated");
  assert.ok(approx["tech.string.vmp_hot"].assumptions.some((n) => n.code === "as_vmp_from_pmax"));
  assert.ok(approx["tech.string.vmp_hot"].inputs.some((i) => i.name === "module.tcVmpPct" && i.grade === "assumption" && i.basis === "method"));
  const short = by(run(tech({ module: { ...MODULE, tcVmpPct: undefined }, layout: { modulesPerString: 2, stringsPerMppt: 1, mpptsUsed: 1 } })));
  assert.equal(short["tech.string.vmp_hot"].outcome, "attention", "below the window on an approximated coefficient: a question");
  // with neither coefficient the check is incomplete and gives only the indicative spread
  const r = by(run(tech({ module: { ...MODULE, tcVmpPct: undefined, tcPmaxPct: undefined } })));
  const hot = r["tech.string.vmp_hot"];
  assert.equal(hot.status, "incomplete");
  assert.deepEqual(hot.missing, [{ item: "module.tcVmpPct", where: "datasheet", question: "q_tech_params" }]);
  assert.ok(Array.isArray(hot.result.indicativeMarginTempC), "the Voc and Pmax coefficients give an indicative spread, never a verdict");
  assert.equal(r["tech.string.voc_cold"].status, "estimated");
  const noLayout = by(run(tech({ layout: { modulesPerString: 6 } })));
  assert.equal(noLayout["tech.string.isc"].status, "incomplete");
  assert.deepEqual(noLayout["tech.string.isc"].missing, [{ item: "layout.stringsPerMppt", where: "installer", question: "q_string_layout" }]);
  assert.equal(noLayout["tech.string.layout_count"], undefined, "no layout count to compare");
});

test("the module's power can come from the offer's one panel line; the layout is compared with the panels offered", () => {
  const fromOffer = by(run(tech({ module: { ...MODULE } })));
  const dc = fromOffer["tech.string.dc_power"];
  assert.equal(dc.status, "estimated");
  assert.ok(dc.inputs.some((i) => i.name === "module.pmax" && i.value === 550 && i.grade === "proposal"), "550 W is the offer's own rating");
  assert.ok(dc.inputs.some((i) => i.name === "inverter.acKw" && i.grade === "proposal"), "and the inverter's AC power, the offer's too");
  const off = by(run(tech({ layout: { modulesPerString: 6, stringsPerMppt: 1, mpptsUsed: 1 } })));
  assert.equal(off["tech.string.layout_count"].code, "layout_count_off");
  assert.equal(off["tech.string.layout_count"].outcome, "attention");
  assert.deepEqual(off["tech.string.layout_count"].result.values, [6, 12]);
  // two different panel lines: no single rating to borrow
  const two = by(run(tech({ module: { ...MODULE } }), (o) => { o.lines.push({ ...o.lines[0], id: "L9", unitRating: F(450) }); }));
  assert.equal(two["tech.string.dc_power"].status, "incomplete");
  assert.ok(two["tech.string.dc_power"].missing.some((m) => m.item === "module.pmax"));
});

test("a battery in the offer is never called compatible: the maker's statement is what is missing", () => {
  const b = by(run(null))["tech.battery_link"];
  assert.equal(b.status, "incomplete");
  assert.equal(b.code, "battery_link_unknown");
  assert.deepEqual(b.missing.map((m) => [m.item, m.where]), [["battery_inverter_compat", "maker_statement"], ["battery_voltage_current", "datasheet"]]);
  assert.deepEqual(b.questions, [{ code: "q_compat_statement" }]);
  const none = by(run(null, (o) => { o.lines.splice(2, 1); o.stated.batteryKwhNominal = F(null); }));
  assert.equal(none["tech.battery_link"], undefined, "no battery, no battery link");
});

test("nothing in a technical record cites a standard or claims safety", () => {
  const text = JSON.stringify(run(tech()));
  assert.ok(!/IEC|EN 62548|NEC|certified|approved|compliant|safe/i.test(text.replace(/"unsafe[^"]*"/g, "")));
});
