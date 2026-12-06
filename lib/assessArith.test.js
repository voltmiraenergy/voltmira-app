import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessArith } from "./assessArith.js";
import { goodOffer, ctxOf, F, U } from "./assessFixtures.testutil.js";

const run = (mutate) => assessArith(ctxOf(goodOffer(mutate)));
const by = (recs) => Object.fromEntries(recs.map((r) => [r.id, r]));

test("a proposal that agrees with itself is validated, check by check", () => {
  const r = run();
  assert.deepEqual(validateRecords(r), []);
  const m = by(r);
  assert.deepEqual(Object.keys(m).sort(), ["doc.arith.ac", "doc.arith.battery", "doc.arith.dc", "doc.arith.lines", "doc.arith.total"]);
  for (const rec of r) { assert.equal(rec.status, "validated", rec.id); assert.equal(rec.outcome, "ok", rec.id); }
  assert.equal(m["doc.arith.lines"].code, "arith_lines_ok");
  assert.deepEqual([m["doc.arith.lines"].result.checked, m["doc.arith.lines"].result.consistent], [5, 5]);
  assert.equal(m["doc.arith.total"].code, "arith_total_ok_vat", "60,806 before 20 % VAT is 72,967.20 with it");
  assert.equal(m["doc.arith.total"].result.linesTotal, 60806);
  assert.equal(m["doc.arith.dc"].result.linesValue, 6.6);
  assert.equal(m["doc.arith.ac"].result.statedValue, 6);
  assert.equal(m["doc.arith.battery"].result.linesKwh, 10.24);
  // every input is the document's own
  for (const rec of r) assert.ok(rec.inputs.every((i) => i.grade === "proposal"), rec.id + " inputs are proposal-grade");
});

test("when the lines already include the VAT the total is the sum, and a total that is neither is off", () => {
  const same = by(run((o) => { o.stated.priceTotal = F(60806); o.vatIncluded = F(false); }));
  assert.equal(same["doc.arith.total"].code, "arith_total_ok");
  const neither = by(run((o) => { o.stated.priceTotal = F(65000); }));
  assert.equal(neither["doc.arith.total"].code, "arith_total_off");
  assert.equal(neither["doc.arith.total"].status, "incompatible", "both numbers are in the document");
  assert.deepEqual(neither["doc.arith.total"].result.values, [60806, 65000], "and both are shown: the reading of the lines that is closest to the stated total");
  assert.equal(neither["doc.arith.total"].outcome, "problem", "6.5 % apart is a potential issue");
  const slight = by(run((o) => { o.stated.priceTotal = F(63000); }));
  assert.equal(slight["doc.arith.total"].outcome, "attention", "3.5 % apart is a question");
  const far = by(run((o) => { o.stated.priceTotal = F(120000); }));
  assert.equal(far["doc.arith.total"].outcome, "problem", "far apart is a potential issue");
  const noVat = by(run((o) => { o.vatRatePct = F(null); o.stated.priceTotal = F(72967.2); }));
  assert.equal(noVat["doc.arith.total"].code, "arith_total_off", "without a VAT rate the lines cannot be carried to a total with VAT");
});

test("a line whose arithmetic fails is an incompatibility when the document says both numbers", () => {
  const m = by(run((o) => { o.lines[2].lineTotal = F(2150); }));
  const l = m["doc.arith.lines"];
  assert.equal(l.code, "arith_lines_off");
  assert.equal(l.status, "incompatible");
  assert.equal(l.outcome, "attention", "one line");
  assert.deepEqual(l.result.values, [21500, 2150]);
  assert.deepEqual([l.result.checked, l.result.consistent], [5, 4]);
  assert.deepEqual(l.questions, [{ code: "q_arith_lines", params: { lines: "L3" } }]);
  const two = by(run((o) => { o.lines[2].lineTotal = F(2150); o.lines[1].lineTotal = F(1420); }));
  assert.equal(two["doc.arith.lines"].outcome, "problem", "two lines");
});

test("the same failure shown by a value the document did not back is an estimate with outcome problem", () => {
  // the reader found the words but not this number (quote_only), and the person confirmed it anyway
  const m = by(run((o) => { o.lines[2].lineTotal = F(2150, { check: "quote_only" }); }));
  const l = m["doc.arith.lines"];
  assert.equal(l.status, "estimated");
  assert.equal(l.outcome, "problem");
  assert.ok(l.limitations.some((x) => x.code === "capped_incompatible_typed"));
  assert.ok(l.assumptions.some((x) => x.code === "as_unchecked_values"));
  // a value the person typed over the reading
  const typed = by(run((o) => { o.lines[0].quantity = U(14); }));
  assert.equal(typed["doc.arith.lines"].status, "estimated");
  assert.equal(typed["doc.arith.dc"].status, "estimated", "14 x 550 W is 7.7 kWp against the stated 6.6, from a typed count");
  assert.equal(typed["doc.arith.dc"].code, "arith_dc_off");
  assert.deepEqual(typed["doc.arith.dc"].result.values, [7.7, 6.6]);
  // a sound sum made of one typed number can no longer be called validated
  const soundButTyped = by(run((o) => { o.lines[0].quantity = U(12); }));
  assert.equal(soundButTyped["doc.arith.dc"].status, "estimated");
  assert.equal(soundButTyped["doc.arith.dc"].outcome, "ok");
  // a value that was never confirmed counts as an assumption, the weakest
  const unconfirmed = by(run((o) => { o.lines[0].quantity = F(12, { confirmed: false }); }));
  assert.equal(unconfirmed["doc.arith.dc"].status, "estimated");
  assert.ok(unconfirmed["doc.arith.dc"].inputs.some((i) => i.grade === "assumption"));
});

test("the sizes: panels against the stated DC capacity, inverters against the AC, batteries against the nominal and usable", () => {
  const dc = by(run((o) => { o.lines[0].quantity = F(11); o.lines[0].lineTotal = F(11 * 1150.5); }));
  assert.equal(dc["doc.arith.dc"].code, "arith_dc_off");
  assert.deepEqual(dc["doc.arith.dc"].result.values, [6.05, 6.6]);
  assert.deepEqual(dc["doc.arith.dc"].questions, [{ code: "q_arith_dc", params: { lines: 6.05, stated: 6.6 } }]);
  assert.equal(by(run((o) => { o.stated.dcKwp = F(6.62); }))["doc.arith.dc"].code, "arith_dc_ok", "within 1.5 %");
  assert.equal(by(run((o) => { o.stated.acKw = F(8); }))["doc.arith.ac"].code, "arith_ac_off");
  const usable = by(run((o) => { o.stated.batteryKwhNominal = F(null); o.stated.batteryKwhUsable = F(9.2); }));
  assert.equal(usable["doc.arith.battery"].code, "arith_battery_ok", "usable can be at most the nominal");
  const tooMuch = by(run((o) => { o.stated.batteryKwhNominal = F(null); o.stated.batteryKwhUsable = F(12); }));
  assert.equal(tooMuch["doc.arith.battery"].code, "arith_battery_off");
  assert.equal(by(run((o) => { o.stated.batteryKwhNominal = F(13); }))["doc.arith.battery"].code, "arith_battery_off");
  // nothing stated, nothing to compare: no record for that size
  const none = by(run((o) => { o.stated.dcKwp = F(null); o.stated.acKw = F(null); o.stated.batteryKwhNominal = F(null); }));
  assert.deepEqual(Object.keys(none).sort(), ["doc.arith.lines", "doc.arith.total"]);
});

test("what cannot be checked is incomplete and says what is missing", () => {
  const noPrices = by(run((o) => { for (const l of o.lines) { l.unitPrice = F(null); l.lineTotal = F(null); } }));
  assert.equal(noPrices["doc.arith.lines"].status, "incomplete");
  assert.deepEqual(noPrices["doc.arith.lines"].missing.map((m) => m.item), ["line_prices"]);
  assert.equal(noPrices["doc.arith.total"].status, "incomplete");
  assert.ok(noPrices["doc.arith.total"].missing.some((m) => m.item === "line_totals"));
  const noLines = by(run((o) => { o.lines = []; }));
  assert.equal(noLines["doc.arith.lines"].status, "incomplete");
  assert.equal(noLines["doc.arith.dc"].status, "incomplete", "a stated size with no lines behind it");
  assert.deepEqual(noLines["doc.arith.dc"].missing.map((m) => m.item), ["panel_lines"]);
  const noTotal = by(run((o) => { o.stated.priceTotal = F(null); }));
  assert.ok(noTotal["doc.arith.total"].missing.some((m) => m.item === "stated_total"));
  const noRating = by(run((o) => { o.lines[0].unitRating = F(null); }));
  assert.deepEqual(noRating["doc.arith.dc"].missing.map((m) => m.item), ["panel_ratings"]);
  for (const recs of [noPrices, noLines, noTotal, noRating]) assert.deepEqual(validateRecords(Object.values(recs)), []);
});

test("a line the client already owns is not part of the offer's size", () => {
  const m = by(run((o) => { o.lines[0].owned = true; }));
  assert.equal(m["doc.arith.dc"].status, "incomplete", "no panel the client is buying");
  assert.equal(m["doc.arith.total"].code, "arith_total_ok_vat", "the document's own total still adds up over every priced line");
});
