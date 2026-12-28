import { test } from "node:test";
import assert from "node:assert/strict";
import { warrantyEnds } from "./studioWarranty.js";

test("a warranty runs from this job's handover, for its own equipment's years", () => {
  const w = warrantyEnds({ from: "2026-05-10", work: 5, inverter: 10, panel: 15 }, "ro");
  assert.deepEqual(w.map((x) => x.text), ["până la 10.05.2031", "până la 10.05.2036", "până la 10.05.2041"]);
});
test("before the handover it says how many years, and nothing set is said as not set", () => {
  const w = warrantyEnds({ inverter: 5, panel: 25 }, "ro");
  assert.equal(w[1].text, "5 ani de la predare");
  assert.equal(w[2].text, "25 de ani de la predare");
  assert.ok(!/undefined|NaN|0/.test(w[0].text));
});
