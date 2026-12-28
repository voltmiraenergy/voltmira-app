import { test } from "node:test";
import assert from "node:assert/strict";
import { MEASURES, measured, measuredAll } from "./handover.js";

const q = (k) => MEASURES.find((x) => x.k === k);
test("nothing typed is not measured, never a value", () => {
  for (const m of MEASURES) assert.equal(measured(m, "", { maxDcV: 800 }).ok, null);
  assert.equal(measured(q("riso"), "abc").ok, null);
  assert.equal(measuredAll({}, {}), false);
});
test("values are held against their limits, comma or point", () => {
  assert.equal(measured(q("earth"), "2,7").ok, true);
  assert.equal(measured(q("earth"), "6").ok, false);
  assert.equal(measured(q("voc"), "820", { maxDcV: 800 }).ok, false);
  assert.equal(measured(q("riso"), "0.4").ok, false);
  assert.equal(measuredAll({ riso: "20", voc: "560", earth: "3", rcd: "28", lom: "ok", polarity: "ok" }, { maxDcV: 800 }), true);
  assert.equal(measuredAll({ riso: "20", voc: "560", earth: "3", rcd: "28", lom: "bad", polarity: "ok" }, { maxDcV: 800 }), false);
});
