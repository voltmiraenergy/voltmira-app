import { test } from "node:test";
import assert from "node:assert/strict";
import { FIELD_STATES, fieldState, isCorrected, inputState, offerFields, fieldSummary } from "./fieldState.js";
import { normalizeOffer, emptyOffer, SCOPE_ITEMS } from "./offerModel.js";
import { rawGoodOffer, F, U } from "./assessFixtures.testutil.js";

const read = { kind: "proposal", page: 1, label: "", quote: "6,6 kWp", check: "verified" };

test("each value gets one plain state from what it already carries", () => {
  assert.equal(fieldState(F(6.6)), "extracted", "read, found on the page, confirmed");
  assert.equal(fieldState(F(6.6, { confirmed: false })), "needs_confirmation");
  assert.equal(fieldState(F(6.6, { check: "quote_only" })), "needs_confirmation", "its number was not found in the quote");
  assert.equal(fieldState(F(6.6, { check: "unverified" })), "needs_confirmation");
  assert.equal(fieldState(F(6.6, { kind: "scan" })), "needs_confirmation", "read from an image: always checked by the person");
  assert.equal(fieldState(F(6.6, { kind: "datasheet" })), "official");
  assert.equal(fieldState(U(6.6)), "provided_by_you");
  assert.equal(fieldState(F(null)), "not_provided");
  assert.equal(fieldState({ value: null, source: { kind: "proposal", check: "unreadable" } }), "unreadable");
  // two documents disagree: conflicting until the person picks one (or types their own); then the state of what they chose
  assert.equal(fieldState({ value: null, source: { kind: null }, conflict: [{ value: 6.6, source: read }, { value: 7.2, source: read }] }), "conflicting");
  assert.equal(fieldState({ value: 6.6, source: read, confirmed: true, conflict: [{ value: 6.6, source: read }, { value: 7.2, source: read }] }), "extracted");
  assert.equal(fieldState({ value: 7, source: { kind: "user" }, conflict: [{ value: 6.6, source: read }, { value: 7.2, source: read }] }), "provided_by_you");
  assert.equal(fieldState(null), "not_provided");
  for (const f of [F(1), F(null), U(1), F(1, { kind: "scan" })]) assert.ok(FIELD_STATES.includes(fieldState(f)));
});

test("a corrected value is the person's, and is known to be a correction", () => {
  const o = normalizeOffer({ stated: { dcKwp: { value: 6.2, source: { kind: "user" }, confirmed: true, _orig: { value: 6.6, source: read } } } });
  assert.equal(fieldState(o.stated.dcKwp), "provided_by_you");
  assert.equal(isCorrected(o.stated.dcKwp), true);
  assert.equal(isCorrected(F(6.6)), false);
});

test("the inputs of a finding map to the same states by their grade", () => {
  const cases = { datasheet: "official", proposal: "extracted", public_data: "external", user_entered: "provided_by_you", assumption: "estimated", derived: "calculated" };
  for (const [grade, st] of Object.entries(cases)) assert.equal(inputState({ name: "x", value: 1, grade }), st, grade);
  assert.equal(inputState({ name: "x", value: null, grade: "proposal" }), "not_provided");
});

test("the offer's fields are listed with their paths, scope included, and summed up small", () => {
  const paths = offerFields(normalizeOffer(rawGoodOffer())).map(([p]) => p);
  assert.ok(paths.includes("stated.dcKwp") && paths.includes("claims.annualKwh") && paths.includes("currency"));
  assert.ok(paths.some((p) => /^lines\.[^.]+\.unitPrice$/.test(p)));
  for (const k of SCOPE_ITEMS) assert.ok(paths.includes(`scope.${k}`), k);
  const good = fieldSummary(normalizeOffer(rawGoodOffer()));
  assert.deepEqual(Object.keys(good.counts), FIELD_STATES);
  assert.equal(good.counts.needs_confirmation, 0); assert.ok(good.counts.extracted > 20);
  assert.deepEqual(good.corrected, []);
  const raw = rawGoodOffer();
  raw.stated.dcKwp = { value: 6.2, source: { kind: "user" }, confirmed: true, _orig: { value: 6.6, source: read } };
  raw.claims.annualKwh = F(8300, { confirmed: false });
  raw.scope.permits = { status: "excluded", source: { kind: "user" }, _orig: { status: "included", source: read } };
  const s = fieldSummary(normalizeOffer(raw));
  assert.deepEqual(s.corrected, ["stated.dcKwp", "scope.permits"]);
  assert.deepEqual(s.needsConfirmation, ["claims.annualKwh"]);
  const empty = fieldSummary(emptyOffer());
  assert.equal(empty.counts.extracted, 0); assert.ok(empty.counts.not_provided > 10);
  const many = emptyOffer(); many.lines = Array.from({ length: 30 }, (_, i) => ({ id: "L" + i, quantity: F(1, { confirmed: false }), unitRating: F(1, { confirmed: false }), unitPrice: F(1, { confirmed: false }), lineTotal: F(1, { confirmed: false }), warrantyYears: F(null) }));
  assert.equal(fieldSummary(many).needsConfirmation.length, 40, "capped, so it can travel with the result");
});
