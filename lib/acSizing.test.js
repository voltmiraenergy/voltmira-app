import { test } from "node:test";
import assert from "node:assert/strict";
import { acOutput, rcdRating, BREAKERS } from "./acSizing.js";

const IZ = { 1: { 4: 36, 6: 46, 10: 63, 16: 85, 25: 112, 35: 138, 50: 168, 70: 213, 95: 258, 120: 299 }, 3: { 4: 32, 6: 41, 10: 57, 16: 76, 25: 96, 35: 119, 50: 144, 70: 184, 95: 223, 120: 259 } };

test("the cable always carries at least what its breaker lets through", () => {
  for (const phases of [1, 3]) for (let kw = 1; kw <= 130; kw++) {
    const o = acOutput(kw, phases);
    if (!o.cable) continue;
    assert.ok(o.breaker >= o.amps, `${kw} kW ${phases}~`);
    assert.ok(IZ[phases][o.mm2] >= o.breaker, `${kw} kW ${phases}~: ${o.mm2} mm² behind ${o.breaker} A`);
  }
});

test("usual sizes", () => {
  assert.deepEqual([acOutput(6, 3).breaker, acOutput(6, 3).cable], [16, "5G4 mm²"]);
  assert.deepEqual([acOutput(6, 1).breaker, acOutput(6, 1).cable], [40, "3G6 mm²"]);
  assert.equal(acOutput(300, 3).cable, null, "a plant this size is sized in the project");
  assert.equal(rcdRating(16), 25);
  assert.equal(rcdRating(125), null);
  assert.ok(BREAKERS.includes(63));
});
