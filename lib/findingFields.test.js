import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords, confidenceOf, severityOf, reviewOf } from "@voltmira/engine/evidence";
import { assessOffer } from "./assessOffer.js";
import { KNOWN_CHECKS, addFindingFields } from "./findingFields.js";
import { rawGoodOffer, SUN, SITE, USE, TECH, fuzzInputs } from "./assessFixtures.testutil.js";

const CLIMATE = { tMinC: -24, tMaxC: 38, period: "2001-2020", db: "NASA POWER (MERRA-2)" };
const CLIPPING = { ratios: [0.6, 0.8, 1], lostPct: [9, 3, 0] };
const full = () => assessOffer({ offer: rawGoodOffer(), site: SITE, sun: SUN, use: USE, tech: TECH, climate: CLIMATE, clipping: CLIPPING, today: "2026-11-05" }).assessment;
const rec = (a, id) => a.records.find((r) => r.id === id);

test("every check the assessment can return is in the finding table, and every finding follows the written rules", () => {
  const seen = new Set();
  for (const inp of [{ offer: rawGoodOffer(), site: SITE, sun: SUN, use: USE, tech: TECH, climate: CLIMATE, clipping: CLIPPING }, ...fuzzInputs(11, 300)]) {
    const r = assessOffer({ today: "2026-11-05", ...inp });
    assert.equal(r.ok, true, r.ok ? "" : r.problems.join("; "));
    assert.deepEqual(validateRecords(r.assessment.records), [], "observed and expected have a valid shape; confidence, severity and review are the rules' own");
    for (const x of r.assessment.records) {
      seen.add(x.id);
      assert.ok(KNOWN_CHECKS.includes(x.id), `${x.id} is not in the finding table`);
      assert.equal(x.confidence, confidenceOf(x)); assert.equal(x.severity, severityOf(x)); assert.equal(x.review, reviewOf(x));
      if (x.status === "incomplete") {
        assert.equal(x.method, "not_checked", x.id);
        assert.equal(x.observed, null, `${x.id}: an empty check compares nothing`); assert.equal(x.expected, null);
        assert.equal(x.confidence, "none"); assert.equal(x.severity, "info");
      }
      if (x.outcome === "problem" && x.dimension === "technical") { assert.equal(x.severity, "critical"); assert.equal(x.review, true); }
    }
  }
  for (const id of ["doc.arith.total", "energy.production", "fin.claim", "tech.string.voc_cold", "tech.string.layout_count"]) assert.ok(seen.has(id), `the fuzz reached ${id}`);
});

test("a consistent offer: the offer's figures against VoltMira's figures and the limits, each tagged with who it comes from", () => {
  const a = full();
  assert.deepEqual(rec(a, "doc.arith.total").observed, { from: "offer", unit: "MDL", value: 72967.2 });
  assert.deepEqual(rec(a, "doc.arith.total").expected, { from: "voltmira", unit: "MDL", value: 72967.2 });
  assert.equal(rec(a, "doc.arith.total").method, "recalculated");
  assert.equal(rec(a, "doc.arith.total").confidence, "high", "two document figures, re-added");
  const prod = rec(a, "energy.production");
  assert.equal(prod.observed.from, "offer"); assert.equal(prod.observed.value, 8300);
  assert.equal(prod.expected.from, "voltmira"); assert.equal(prod.expected.range.length, 2);
  assert.ok(prod.expected.range[0] <= prod.expected.value && prod.expected.value <= prod.expected.range[1]);
  assert.equal(prod.method, "compared_public_data"); assert.equal(prod.confidence, "medium", "an estimate on PVGIS");
  assert.deepEqual(rec(a, "energy.sizing").expected, { from: "rule", unit: "%", range: [30, 110] }, "the band as written, no float tail");
  assert.deepEqual(rec(a, "tech.string.voc_cold").expected, { from: "rule", unit: "V", max: 600 }, "the inverter's limit");
  assert.equal(rec(a, "tech.string.voc_cold").observed.from, "voltmira", "the cold string voltage is computed");
  assert.equal(rec(a, "tech.string.layout_count").observed.from, "you", "the layout was typed by the person, not read from the offer");
  assert.equal(rec(a, "fin.claim").confidence, "low", "the money rests on a crediting rule nobody has verified yet");
  assert.equal(rec(a, "fin.register").observed, null, "a check that compares no single figure says so");
  assert.equal(a.records.filter((r) => r.review).length, 0, "nothing for an engineer when every limit holds");
});

test("an exceeded electrical limit is critical and goes to an engineer; a typed value keeps it an estimate", () => {
  const tech = structuredClone(TECH); tech.inverter.maxDcV = 300;
  const a = assessOffer({ offer: rawGoodOffer(), site: SITE, sun: SUN, use: USE, tech, climate: CLIMATE, today: "2026-11-05" }).assessment;
  const v = rec(a, "tech.string.voc_cold");
  assert.equal(v.outcome, "problem"); assert.equal(v.status, "estimated", "typed datasheet values never make it stated");
  assert.equal(v.severity, "critical"); assert.equal(v.review, true);
  assert.equal(v.expected.max, 300); assert.ok(v.observed.value > 300);
});

test("addFindingFields: an unknown check is kept and given fields by the rules, never dropped", () => {
  const x = addFindingFields({ id: "new.check", dimension: "energy", code: "c", status: "estimated", outcome: "attention", inputs: [], rule: { id: "r" } });
  assert.equal(x.method, "modelled"); assert.equal(x.observed, null); assert.equal(x.severity, "minor");
});
