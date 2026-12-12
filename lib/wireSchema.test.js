import { test } from "node:test";
import assert from "node:assert/strict";
import { toWireSchema, fromWire, toWire, schemaLoad } from "./wireSchema.js";
import { OFFER_SCHEMA, OFFER_WIRE_SCHEMA } from "./offerReader.js";
import { DATASHEET_SCHEMA, DATASHEET_WIRE_SCHEMA } from "./datasheetReader.js";
import { MOCK_RAW } from "./offerMock.js";
import { SHEET_RAW } from "./datasheetMock.js";
import { DEMOS } from "./offerDemos.js";

const nullable = (t) => ({ anyOf: [{ type: t }, { type: "null" }] });
const obj = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const S = obj({ n: nullable("number"), i: nullable("integer"), s: nullable("string"), b: nullable("boolean"), e: { type: "string", enum: ["a", "b"] }, list: { type: "array", items: obj({ v: nullable("number") }) } });

// The API's limits for structured output (Structured outputs, "Schema complexity limits", read 2026-12-11): at most 16 parameters with a union
// type and 24 optional parameters across the schemas of one request. Each reader sends one schema, so each must have none of either.
test("what the readers send has no union and no optional property, within the API's limits", () => {
  for (const [name, wire] of [["offer", OFFER_WIRE_SCHEMA], ["datasheet", DATASHEET_WIRE_SCHEMA]]) {
    const load = schemaLoad(wire);
    assert.equal(load.unions, 0, name + " has unions");
    assert.equal(load.optional, 0, name + " has optional properties");
    assert.ok(load.properties > 10);
  }
  assert.ok(schemaLoad(OFFER_SCHEMA).unions > 16, "the internal schema alone would be over the limit: the reason the wire form exists");
  assert.equal(JSON.stringify(OFFER_WIRE_SCHEMA).includes("anyOf"), false);
  assert.equal(JSON.stringify(DATASHEET_WIRE_SCHEMA).includes('"null"'), false);
});

test("each kind of union has one wire form, and a union without one is refused", () => {
  const w = toWireSchema(S);
  assert.deepEqual(w.properties.n, { type: "string" });
  assert.deepEqual(w.properties.i, { type: "string" });
  assert.deepEqual(w.properties.s, { type: "string" });
  assert.deepEqual(w.properties.b, { type: "string", enum: ["true", "false", ""] });
  assert.deepEqual(w.properties.e, { type: "string", enum: ["a", "b"] });
  assert.deepEqual(w.properties.list.items.properties.v, { type: "string" });
  assert.throws(() => toWireSchema({ anyOf: [{ type: "string" }, { type: "number" }] }));
  assert.throws(() => toWireSchema(nullable("object")));
});

test("an answer comes back in the internal shape; a number in any other form is refused and named, never guessed", () => {
  const problems = [];
  const v = fromWire(S, { n: "12500.5", i: "3", s: "SolarTech", b: "false", e: "a", list: [{ v: "-0.29" }, { v: "" }, { v: "12 000" }, { v: "12,5" }] }, problems);
  assert.deepEqual(v, { n: 12500.5, i: 3, s: "SolarTech", b: false, e: "a", list: [{ v: -0.29 }, { v: null }, { v: null }, { v: null }] });
  assert.deepEqual(problems, ["$.list[2].v", "$.list[3].v"]);
  const p2 = [];
  assert.deepEqual(fromWire(S, { n: "", i: "3.5", s: "", b: "maybe", e: "b", list: [] }, p2), { n: null, i: null, s: null, b: null, e: "b", list: [] });
  assert.deepEqual(p2, ["$.i", "$.b"]);
  assert.deepEqual(fromWire(S, null, []), { n: null, i: null, s: null, b: null, e: undefined, list: [] }, "a missing answer reads as nothing printed");
});

test("the mock, the datasheet mock and every demo, written as the model writes them, read back exactly", () => {
  const cases = [[OFFER_SCHEMA, MOCK_RAW], [DATASHEET_SCHEMA, SHEET_RAW], ...DEMOS.map((d) => [OFFER_SCHEMA, d.raw])];
  for (const [schema, raw] of cases) {
    const problems = [];
    assert.deepEqual(fromWire(schema, toWire(schema, raw), problems), raw);
    assert.deepEqual(problems, []);
  }
});
