// lib/panelSizing.test.js: the system's power comes from its panels (Batch 14, 2026-12-07).
import { test } from "node:test";
import assert from "node:assert/strict";
import { panelWattOf, panelPower, powerAgrees, panelsForKw, sizeToTarget, powerPatch } from "./panelSizing.js";

const P = (qty, spec = "450 W", extra = {}) => ({ kind: "panel", brand: "Canadian Solar", model: "TOPHiKu6", spec, qty, unit_price: 88, ...extra });
const INV = { kind: "inverter", brand: "Fronius", model: "Symo GEN24 10.0 Plus", spec: "10 kW hybrid", qty: 1, unit_price: 1890 };

test("a panel's rating is read from its line, else from the panel data we hold", () => {
  assert.equal(panelWattOf(P(1)), 450);
  assert.equal(panelWattOf(P(1, "440Wp")), 440);
  assert.equal(panelWattOf({ kind: "panel", brand: "LONGi", model: "Hi-MO 6 Explorer", spec: "", qty: 1 }), 435, "from the supplier data");
  assert.equal(panelWattOf({ kind: "panel", brand: "Acme", model: "Mystery", spec: "", qty: 1 }), 0);
  assert.equal(panelWattOf(INV), 0, "not a panel");
});

test("the power is the panels' count times their rating", () => {
  assert.equal(panelPower([]), null);
  assert.equal(panelPower([INV]), null);
  const pp = panelPower([P(44), INV]);
  assert.equal(pp.kwp, 19.8);
  assert.equal(pp.count, 44);
  assert.equal(pp.known, true);
  // two panel lines add up
  assert.equal(panelPower([P(10), P(4, "400 W")]).kwp, 6.1);
  // one rating unknown: the power stays typed
  const unk = panelPower([P(10), { kind: "panel", brand: "Acme", model: "X", qty: 2 }]);
  assert.equal(unk.known, false);
  assert.equal(unk.kwp, 0);
});

test("an older quote's typed power is compared with its panels, not changed", () => {
  const pp = panelPower([P(44)]);
  assert.equal(powerAgrees(65.5, pp), false, "65.5 kW over 44 x 450 W");
  assert.equal(powerAgrees(19.8, pp), true);
  assert.equal(powerAgrees(19.84, pp), true, "within rounding");
  assert.equal(powerAgrees(6, null), true, "no panels: nothing to disagree with");
  assert.deepEqual(powerPatch([P(44)], { follow: false }), {}, "an undecided older quote keeps its power");
});

test("a target power sets the panel count, and the power follows the count", () => {
  assert.equal(panelsForKw(6, 450), 13);
  assert.equal(panelsForKw(0.1, 450), 1, "at least one panel");
  assert.equal(panelsForKw(6, 0), 0);
  const s = sizeToTarget([P(44), INV], 6);
  assert.equal(s.bom[0].qty, 13);
  assert.equal(s.kw, 5.85);
  assert.deepEqual(s.bom[1], INV, "the other lines are left alone");
  // the largest panel line takes up the difference
  const two = sizeToTarget([P(4, "400 W"), P(20)], 10);
  assert.equal(two.bom[0].qty, 4);
  assert.equal(two.bom[1].qty, 19);
  assert.equal(sizeToTarget([INV], 6), null, "no panels: nothing to size");
  assert.deepEqual(powerPatch([P(14), INV]), { kw: 6.3 });
  assert.deepEqual(powerPatch([INV]), {});
});
