import { test } from "node:test";
import assert from "node:assert/strict";
import { CT, ct } from "./changeText.js";

test("every key has all four languages, the same placeholders, and no banned punctuation", () => {
  const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join(",");
  for (const [k, e] of Object.entries(CT)) {
    for (const l of ["en", "ro", "ru", "uk"]) {
      assert.ok(typeof e[l] === "string" && e[l].trim(), `${k} ${l}`);
      assert.equal(holes(e[l]), holes(e.en), `${k} ${l} placeholders`);
      assert.ok(!/[—–·✓✔…]/.test(e[l]), `${k} ${l} has a banned mark`);
    }
    assert.ok(!/[ыэёъ]/i.test(e.uk), `${k} uk has a Russian letter`);
  }
});

test("a question for every kind of change, and a reason for every refusal", () => {
  for (const k of ["won", "lost", "reopen", "delete"]) assert.ok(CT[k + "_q"] && CT[k + "_qs"] && CT[k + "_yes"] && CT[k + "_p"], k);
  for (const k of ["record", "payment"]) assert.ok(CT[k + "_q"] && CT[k + "_yes"], k);
  for (const e of ["owner_only", "has_payments", "signed_online", "advance_paid", "not_signed", "not_found"]) assert.ok(CT["e_" + e], e);
  assert.equal(ct("issue", "ro", { n: 1, of: 3, v: "111.870 lei" }), "Se emite factura 1 din 3: 111.870 lei.");
});
