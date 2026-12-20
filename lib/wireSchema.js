// lib/wireSchema.js: the shape a reader's schema takes on the wire, so the API's structured output accepts it.
//
// Structured output compiles the schema into a grammar, and the API limits how complex it may be. Its documentation (Structured outputs,
// "Schema complexity limits", read 2026-12-11): the limits "apply to all requests with `output_config.format`"; at most 24 optional
// parameters ("Each parameter not listed in `required` counts") and at most 16 "parameters that use `anyOf` or type arrays (for example,
// `"type": ["string", "null"]`)". Our readers describe "a number, or nothing printed" as anyOf [number, null], about eighty times in the
// offer schema alone, so the schema the readers keep for themselves (the INTERNAL schema, which their checks read) is not the one sent.
//
// The WIRE schema is derived from it, one rule per kind of union:
//   anyOf [number|integer, null]  ->  string: "" when nothing is printed, else a plain number ("12500.5", "-0.29"); anything else is refused
//   anyOf [string, null]          ->  string: "" when nothing is printed
//   anyOf [boolean, null]         ->  string enum "true" | "false" | ""
// Every other node is kept as it is, and every property stays required, so the wire schema has no union and no optional parameter.
// fromWire() turns an answer back into the internal shape and lists every value it had to refuse; toWire() does the reverse (for the
// development mock and the demonstrations, which are written in the internal shape). Pure.

const isNullable = (n) => Array.isArray(n && n.anyOf) && n.anyOf.length === 2 && n.anyOf.some((x) => x && x.type === "null");
const innerType = (n) => (n.anyOf.find((x) => x && x.type !== "null") || {}).type;

/** The schema as it is sent: no `anyOf`, no optional property. Throws on a union it has no rule for, so a new one cannot slip through. */
export function toWireSchema(node) {
  if (!node || typeof node !== "object") return node;
  if (node.anyOf) {
    if (!isNullable(node)) throw new Error("wireSchema: only anyOf [T, null] has a wire form");
    const t = innerType(node);
    if (t === "number" || t === "integer" || t === "string") return { type: "string" };
    if (t === "boolean") return { type: "string", enum: ["true", "false", ""] };
    throw new Error(`wireSchema: no wire form for a nullable ${t}`);
  }
  if (node.type === "object") {
    return { type: "object", additionalProperties: false, required: Object.keys(node.properties), properties: Object.fromEntries(Object.entries(node.properties).map(([k, v]) => [k, toWireSchema(v)])) };
  }
  if (node.type === "array") return { type: "array", items: toWireSchema(node.items) };
  return { ...node };
}

/** How a reader is told to write the wire shape: appended to each reader's system prompt (offer, datasheet, bill). */
export const WIRE_RULES = `Write every number as text: plain digits with a decimal point and no thousands separators, for example "12500.5" or "-0.29". Write "true" or "false" for yes and no. When a value, a page or a quote is not printed, write an empty string "".`;

const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/**
 * An answer in the wire shape, back in the internal one. A value that does not fit (a number written "12 000" or "12,5", a page that is not
 * a whole number) becomes null and is listed in `problems` with its path: refused, never guessed.
 * @param {object} schema the INTERNAL schema
 */
export function fromWire(schema, value, problems = [], path = "$") {
  if (isNullable(schema)) {
    const t = innerType(schema);
    if (value === "" || value == null) return null;
    const s = String(value).trim();
    if (t === "string") return s || null;
    if (t === "boolean") { if (s === "true") return true; if (s === "false") return false; problems.push(path); return null; }
    if (!PLAIN_NUMBER.test(s)) { problems.push(path); return null; }
    const n = Number(s);
    if (!Number.isFinite(n) || (t === "integer" && !Number.isInteger(n))) { problems.push(path); return null; }
    return n;
  }
  if (schema.type === "object") {
    const v = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return Object.fromEntries(Object.entries(schema.properties).map(([k, s]) => [k, fromWire(s, v[k], problems, `${path}.${k}`)]));
  }
  if (schema.type === "array") return (Array.isArray(value) ? value : []).map((x, i) => fromWire(schema.items, x, problems, `${path}[${i}]`));
  return value;
}

/** An answer in the internal shape, written as the model writes it on the wire. */
export function toWire(schema, value) {
  if (isNullable(schema)) {
    if (value == null) return "";
    return String(value);
  }
  if (schema.type === "object") {
    const v = value && typeof value === "object" ? value : {};
    return Object.fromEntries(Object.entries(schema.properties).map(([k, s]) => [k, toWire(s, v[k])]));
  }
  if (schema.type === "array") return (Array.isArray(value) ? value : []).map((x) => toWire(schema.items, x));
  return value;
}

/** How the API would count a schema against its limits: properties with a union type, and properties not listed in `required`. */
export function schemaLoad(node) {
  let unions = 0, optional = 0, properties = 0;
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (n.anyOf || Array.isArray(n.type)) unions++;
    if (n.anyOf) n.anyOf.forEach(walk);
    if (n.type === "object" && n.properties) {
      const req = new Set(n.required || []);
      for (const [k, v] of Object.entries(n.properties)) { properties++; if (!req.has(k)) optional++; walk(v); }
    }
    if (n.type === "array") walk(n.items);
  };
  walk(node);
  return { unions, optional, properties };
}
