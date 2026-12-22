import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessScope, ESSENTIAL_SCOPE } from "./assessScope.js";
import { goodOffer, ctxOf, F, U } from "./assessFixtures.testutil.js";

const run = (mutate) => assessScope(ctxOf(goodOffer(mutate)));
const by = (recs) => Object.fromEntries(recs.map((r) => [r.id, r]));
const none = (key) => (o) => { o.scope[key] = { status: "not_stated", source: {} }; };

test("a proposal that states its scope, names its equipment and its terms has nothing to ask about them", () => {
  const r = run();
  assert.deepEqual(validateRecords(r), []);
  const m = by(r);
  assert.deepEqual(Object.keys(m), ["evidence.scope", "evidence.equipment", "evidence.terms", "price.reference"]);
  assert.deepEqual([m["evidence.scope"].status, m["evidence.scope"].outcome, m["evidence.scope"].code], ["stated", "ok", "scope_ok"]);
  assert.deepEqual([m["evidence.equipment"].status, m["evidence.equipment"].outcome, m["evidence.equipment"].code], ["stated", "ok", "equipment_named"]);
  assert.deepEqual([m["evidence.terms"].status, m["evidence.terms"].outcome, m["evidence.terms"].code], ["stated", "ok", "terms_ok"]);
  assert.equal(m["evidence.terms"].result.paymentSumPct, 100);
  assert.ok(m["evidence.scope"].inputs.every((i) => i.grade === "proposal"));
});

test("an essential item left out or excluded is a gap, and each gap is a question", () => {
  const m = by(run((o) => { none("dc_protection")(o); none("earthing")(o); o.scope.grid_application = { status: "excluded", source: { kind: "proposal", page: 1, label: "", quote: "Nu include aviz de racordare", check: "verified" } }; }));
  const s = m["evidence.scope"];
  assert.equal(s.code, "scope_gaps");
  assert.equal(s.outcome, "attention");
  assert.deepEqual(s.result.essentialGaps.sort(), ["dc_protection", "earthing", "grid_application"]);
  assert.deepEqual(s.result.excluded, ["grid_application"]);
  assert.deepEqual(s.questions.map((q) => q.code).sort(), ["q_earthing", "q_grid_application", "q_protections"]);
  // a missing item that is not essential is listed and asked about, but does not turn the outcome
  const minor = by(run(none("monitoring")));
  assert.equal(minor["evidence.scope"].outcome, "ok");
  assert.deepEqual(minor["evidence.scope"].questions.map((q) => q.code), ["q_monitoring"]);
  assert.deepEqual(ESSENTIAL_SCOPE, ["dc_protection", "ac_protection", "earthing", "grid_application", "commissioning", "documents"]);
});

test("a scope item the person set is theirs; one the document does not mention is a fact about the document", () => {
  const m = by(run((o) => { o.scope.earthing = { status: "included", source: { kind: "user", page: null, label: "", quote: "", check: null } }; none("meter")(o); }));
  const inputs = Object.fromEntries(m["evidence.scope"].inputs.map((i) => [i.name, i.grade]));
  assert.equal(inputs["scope: earthing"], "user_entered");
  assert.equal(inputs["scope: meter"], "proposal", "it does not say: that is what the document states");
  assert.equal(m["evidence.scope"].status, "estimated", "one typed item means the record is no longer a statement about the proposal");
  assert.ok(m["evidence.scope"].limitations.some((l) => l.code === "capped_typed_input"));
});

test("equipment is named by make and model; a line without them, or no panel or inverter at all, is asked about", () => {
  const unnamed = by(run((o) => { o.lines[1].model = ""; }));
  assert.equal(unnamed["evidence.equipment"].code, "equipment_unnamed");
  assert.deepEqual(unnamed["evidence.equipment"].result.unnamed, ["L2"]);
  assert.deepEqual(unnamed["evidence.equipment"].questions.map((q) => q.code), ["q_equipment", "q_datasheets"]);
  const noInv = by(run((o) => { o.lines.splice(1, 1); }));
  assert.equal(noInv["evidence.equipment"].code, "equipment_unnamed");
  assert.equal(noInv["evidence.equipment"].result.hasInverter, false);
  const noLines = by(run((o) => { o.lines = []; }));
  assert.equal(noLines["evidence.equipment"].status, "incomplete");
  assert.deepEqual(noLines["evidence.equipment"].missing.map((x) => x.item), ["equipment_lines"]);
  // a line the client already owns is not offered equipment
  const owned = by(run((o) => { o.lines[0].owned = true; }));
  assert.equal(owned["evidence.equipment"].result.hasPanel, false);
});

test("warranties, validity and the payment schedule: what is missing, and a schedule that does not add up", () => {
  const m = by(run((o) => { o.terms.warrantyInverterYears = F(null); o.terms.validityDays = F(null); }));
  const t = m["evidence.terms"];
  assert.equal(t.code, "terms_gaps");
  assert.deepEqual(t.result.missing.sort(), ["validity", "warranty_inverter"]);
  assert.deepEqual(t.questions.map((q) => q.code).sort(), ["q_validity", "q_warranty"]);
  const noBatteryWarranty = by(run((o) => { o.terms.warrantyBatteryYears = F(null); }));
  assert.deepEqual(noBatteryWarranty["evidence.terms"].result.missing, ["warranty_battery"], "a battery in the offer needs its own warranty");
  const noBatteryAtAll = by(run((o) => { o.lines.splice(2, 1); o.stated.batteryKwhNominal = F(null); o.terms.warrantyBatteryYears = F(null); }));
  assert.equal(noBatteryAtAll["evidence.terms"].code, "terms_ok", "no battery, no battery warranty to ask for");
  const noPayment = by(run((o) => { o.terms.payment = []; }));
  assert.deepEqual(noPayment["evidence.terms"].result.missing, ["payment"]);
  assert.deepEqual(noPayment["evidence.terms"].questions.map((q) => q.code), ["q_payment"]);
  const off = by(run((o) => { o.terms.payment = o.terms.payment.slice(0, 2); }));
  assert.equal(off["evidence.terms"].result.paymentSumPct, 90);
  assert.equal(off["evidence.terms"].result.paymentOff, true);
  assert.equal(off["evidence.terms"].code, "terms_gaps");
  assert.equal(by(run((o) => { o.terms.payment[2].pct = 10.4; }))["evidence.terms"].result.paymentOff, false, "within half a percent");
});

test("the price is never judged: it is incomplete, and only the plain ratios are shown", () => {
  const p = by(run())["price.reference"];
  assert.equal(p.status, "incomplete");
  assert.equal(p.code, "price_no_reference");
  assert.deepEqual(p.missing, [{ item: "price_reference", where: "market_data", question: "q_price_basis" }]);
  assert.equal(p.result.total, 72967.2);
  assert.equal(p.result.perKwp, 11055.64, "72,967.20 / 6.6 kWp");
  assert.equal(p.result.currency, "MDL");
  assert.deepEqual(p.result.byCategory, { panel: 13806, inverter: 14200, battery: 21500, mounting: 6300, installation: 5000 });
  assert.ok(p.limitations.some((l) => l.code === "no_sourced_prices"));
  assert.deepEqual(p.questions, [{ code: "q_price_basis" }]);
  const none = by(run((o) => { o.stated.priceTotal = F(null); for (const l of o.lines) { l.unitPrice = F(null); l.lineTotal = F(null); } }))["price.reference"];
  assert.equal(none.result.total, null);
  assert.equal(none.result.perKwp, null);
  assert.equal(none.status, "incomplete");
});

test("an offer typed in by hand, with nothing said about its work, is not 'leaving out' items: each is unknown and a question (2026-12-22)", async () => {
  const { completenessOf, MISSING_STATES } = await import("./offerVerdicts.js");
  const r = run((o) => { o.origin = "manual"; o.documents = []; for (const k of Object.keys(o.scope)) o.scope[k] = { status: "not_stated", source: {} }; });
  assert.deepEqual(validateRecords(r), []);
  const s = by(r)["evidence.scope"];
  assert.equal(s.code, "scope_unasked");
  assert.equal(s.status, "incomplete", "unknown, not a finding against the offer");
  assert.ok(s.questions.length > 0, "each item is something to ask");
  const rows = completenessOf({ records: r }).rows.filter((x) => x.kind === "scope");
  assert.ok(rows.every((x) => x.state === "not_asked" && !MISSING_STATES.includes(x.state)), "the table says 'not asked yet', never 'missing'");
  // the same items in a document that says nothing about them are still gaps
  const d = by(run((o) => { o.origin = "pdf"; for (const k of Object.keys(o.scope)) o.scope[k] = { status: "not_stated", source: {} }; }))["evidence.scope"];
  assert.equal(d.code, "scope_gaps");
});
