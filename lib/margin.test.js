// The installer's margin: without the VAT they pass on, and honest about labour (lib/margin.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { quoteMargin } from "./margin.js";

const BOM = [{ kind: "panel", qty: 20, unit_price: 80 }, { kind: "inverter", qty: 1, unit_price: 1400 }];

test("VAT is not margin", () => {
  const m = quoteMargin({ grossEur: 6000, bom: BOM, vatPct: 20 });
  assert.equal(m.net, 5000);
  assert.equal(m.vat, 1000);
  assert.equal(m.costs, 3000);
  assert.equal(m.margin, 2000);
  assert.equal(m.pct, 40);
  assert.equal(m.labour, false, "no labour line: a margin before labour");
});

test("a company that charges no VAT keeps the whole price", () => {
  const m = quoteMargin({ grossEur: 6000, bom: BOM, vatPct: 0 });
  assert.equal(m.margin, 3000);
  assert.equal(m.pct, 50);
});

test("a priced labour line is a cost of the job; an empty one is not counted as priced", () => {
  assert.equal(quoteMargin({ grossEur: 6000, bom: [...BOM, { kind: "labour", qty: 1, unit_price: 900 }] }).margin, 2100);
  assert.equal(quoteMargin({ grossEur: 6000, bom: [...BOM, { kind: "labour", qty: 1, unit_price: 900 }] }).labour, true);
  assert.equal(quoteMargin({ grossEur: 6000, bom: [...BOM, { kind: "labour", qty: 1, unit_price: 0 }] }).labour, false);
});

test("nothing to divide by gives zeros, not NaN", () => {
  assert.deepEqual([quoteMargin({ grossEur: 0 }).pct, quoteMargin({ grossEur: NaN, bom: null }).margin], [0, 0]);
});
