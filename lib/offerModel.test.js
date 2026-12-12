import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyOffer, emptyLine, normalizeOffer, offerTotals, checkLineMath, parseNumberLoose, toKw, MAX_LINES, CATEGORIES, SCOPE_ITEMS } from "./offerModel.js";

const F = (value, extra = {}) => ({ value, source: { kind: "proposal", page: 2, label: "", quote: "", check: "verified" }, confirmed: true, ...extra });
const line = (o) => ({ ...emptyLine(o.category || "panel"), id: "L1", ...o });

test("numbers typed the way people write them", () => {
  const cases = [["1 150,50", 1150.5], ["1.150,50", 1150.5], ["1,150.50", 1150.5], ["1150.5", 1150.5], ["12.000", 12000], ["1.150.500", 1150500], ["0,5", 0.5], ["0.5", 0.5], ["6,6", 6.6], ["28 006", 28006], ["  42 ", 42]];
  for (const [s, n] of cases) assert.equal(parseNumberLoose(s), n, s);
  assert.equal(parseNumberLoose("12.000", { lone: "decimal" }), 12);
  for (const bad of ["abc", "", "1e5", "12-3", null, "--5"]) assert.ok(Number.isNaN(parseNumberLoose(bad)), String(bad));
});

test("kilowatts from watts and kilowatts only", () => {
  assert.equal(toKw(550, "Wp"), 0.55);
  assert.equal(toKw(6, "kW"), 6);
  assert.equal(toKw(6.6, "kWp"), 6.6);
  assert.equal(toKw(10, "kWh"), null);
  assert.equal(toKw("x", "W"), null);
});

test("an empty offer survives cleaning unchanged", () => {
  assert.deepEqual(normalizeOffer(emptyOffer()), emptyOffer());
  assert.deepEqual(normalizeOffer(null), emptyOffer());
  assert.deepEqual(normalizeOffer("junk"), emptyOffer());
});

test("a value typed as text is read as a number and marked as the person's own", () => {
  const o = normalizeOffer({ stated: { priceTotal: "28 006,50", dcKwp: 6.6 }, currency: "mdl" });
  assert.equal(o.stated.priceTotal.value, 28006.5);
  assert.equal(o.stated.priceTotal.source.kind, "user");
  assert.equal(o.stated.priceTotal.source.check, null);
  assert.equal(o.stated.dcKwp.value, 6.6);
  assert.equal(o.currency.value, "MDL");
});

test("whatever a browser sends is cleaned: unknown keys, out-of-range numbers, bad enums, control characters, oversize lists", () => {
  const hostile = JSON.parse('{"__proto__":{"polluted":1},"constructor":{"prototype":{"x":1}},"topology":"hovercraft","currency":"BTC","stated":{"dcKwp":-5,"acKw":1e12,"priceTotal":"abc"},"notes":"a\\u0000b<script>"}');
  hostile.lines = Array.from({ length: MAX_LINES + 20 }, (_, i) => ({ category: i % 2 ? "panel" : "teleporter", description: "x".repeat(500), quantity: { value: "7", source: { kind: "hacker", page: -3, quote: "q".repeat(900), check: "verified!" } }, ratingUnit: "parsec" }));
  const o = normalizeOffer(hostile);
  assert.equal({}.polluted, undefined);
  assert.equal(o.topology, "unknown");
  assert.equal(o.currency.value, null);
  assert.equal(o.stated.dcKwp.value, null);
  assert.equal(o.stated.acKw.value, null);
  assert.equal(o.stated.priceTotal.value, null);
  assert.equal(o.notes, "ab<script>");
  assert.equal(o.lines.length, MAX_LINES);
  assert.equal(o.lines[0].category, "other");
  assert.equal(o.lines[1].category, "panel");
  assert.equal(o.lines[0].description.length, 160);
  assert.equal(o.lines[0].ratingUnit, "none");
  assert.equal(o.lines[0].quantity.value, 7);
  assert.equal(o.lines[0].quantity.source.kind, "user", "an unknown kind of source is treated as typed");
  assert.equal(o.lines[0].quantity.source.page, null);
  assert.equal(o.lines[0].quantity.source.quote.length, 300);
  assert.equal(o.lines[0].quantity.source.check, null);
  assert.deepEqual(Object.keys(o).sort(), Object.keys(emptyOffer()).sort(), "no key of the hostile input survives");
});

test("a value read from the document keeps where it was read and how well it was checked", () => {
  const o = normalizeOffer({ lines: [line({ quantity: F(12, { source: { kind: "proposal", page: 3, label: "Oferta", quote: "R2: Panou | 12", check: "verified" } }) })] });
  const q = o.lines[0].quantity;
  assert.deepEqual(q.source, { kind: "proposal", page: 3, label: "Oferta", quote: "R2: Panou | 12", check: "verified" });
  assert.equal(q.confirmed, true);
});

test("scope items are exactly the known ones, each included, excluded or not stated", () => {
  const o = normalizeOffer({ scope: { mounting: { status: "included" }, earthing: { status: "maybe" }, rocket: { status: "included" } } });
  assert.deepEqual(Object.keys(o.scope), SCOPE_ITEMS);
  assert.equal(o.scope.mounting.status, "included");
  assert.equal(o.scope.earthing.status, "not_stated");
  assert.equal("rocket" in o.scope, false);
});

test("what the equipment lines add up to, and which lines could not be counted", () => {
  const o = normalizeOffer({
    lines: [
      line({ category: "panel", quantity: F(12), unitRating: F(550), ratingUnit: "Wp", lineTotal: F(13806) }),
      line({ category: "panel", quantity: F(4), unitRating: F(null), ratingUnit: "Wp" }),
      line({ category: "inverter", quantity: F(1), unitRating: F(6), ratingUnit: "kW", lineTotal: F(14200) }),
      line({ category: "battery", quantity: F(2), unitRating: F(5.12), ratingUnit: "kWh" }),
      line({ category: "inverter", owned: true, quantity: F(1), unitRating: F(5), ratingUnit: "kW" }),
    ],
  });
  const t = offerTotals(o);
  assert.equal(t.dcKwp.value, 6.6);
  assert.deepEqual(t.dcKwp.incomplete, ["L2"]);
  assert.equal(t.acKw.value, 6, "equipment the person already owns is not part of what is offered");
  assert.equal(t.batteryKwh.value, 10.24);
  assert.equal(t.linesTotal, 28006);
  assert.equal(offerTotals(emptyOffer()).dcKwp.value, null);
});

test("quantity times unit price against the line total, and the one reading that would fix a wrong format", () => {
  assert.equal(checkLineMath(line({ quantity: F(12), unitPrice: F(1150.5), lineTotal: F(13806) })).status, "consistent");
  assert.equal(checkLineMath(line({ quantity: F(12) })).status, "unknown");
  // the price was read as 1.15 from "1.150,50" and the total is right: exactly one reading of the printed row makes the arithmetic hold
  const wrong = checkLineMath(line({ quantity: F(12), unitPrice: F(1.15), lineTotal: F(13806), quote: "Panou 550 W | 12 | 1.150,50 | 13.806,00" }));
  assert.equal(wrong.status, "inconsistent");
  assert.deepEqual(wrong.suggestion, { quantity: 12, unitPrice: 1150.5, lineTotal: 13806 });
  // "1.150" and "13.800" can be read two ways that both add up (1150 and 13800, or 1.15 and 13.8): no suggestion is made
  const ambiguous = checkLineMath(line({ quantity: F(12), unitPrice: F(1.15), lineTotal: F(13800), quote: "Panou 550 W | 12 | 1.150 | 13.800" }));
  assert.equal(ambiguous.status, "inconsistent");
  assert.equal(ambiguous.suggestion, undefined);
  // with nothing printed to go on, it only says it does not add up
  assert.deepEqual(checkLineMath(line({ quantity: F(12), unitPrice: F(100), lineTotal: F(5000) })), { status: "inconsistent" });
});

test("every category the reader may use is a known one", () => {
  assert.ok(CATEGORIES.includes("panel") && CATEGORIES.includes("inverter") && CATEGORIES.includes("battery"));
});

test("a value the person changed keeps the reading beside it; a typed value cannot pose as a reading", () => {
  const read = { kind: "proposal", page: 2, label: "", quote: "6,6 kWp", check: "verified" };
  const user = { kind: "user", page: null, label: "", quote: "", check: null };
  const o = normalizeOffer({ stated: { dcKwp: { value: 6.2, source: user, confirmed: true, _orig: { value: 6.6, source: read } } } });
  assert.deepEqual(o.stated.dcKwp._orig, { value: 6.6, source: read });
  assert.equal(o.stated.dcKwp.source.kind, "user");
  const cleared = normalizeOffer({ stated: { dcKwp: { value: null, source: null, _orig: { value: 6.6, source: read } } } });
  assert.equal(cleared.stated.dcKwp.value, null); assert.equal(cleared.stated.dcKwp.source.kind, "user", "a cleared reading is the person's choice");
  assert.equal(cleared.stated.dcKwp._orig.value, 6.6);
  // dropped: an original that was itself typed, an original on a value still marked as read, a junk original
  assert.equal(normalizeOffer({ stated: { dcKwp: { value: 6.2, source: user, _orig: { value: 6.6, source: user } } } }).stated.dcKwp._orig, undefined);
  assert.equal(normalizeOffer({ stated: { dcKwp: { value: 6.2, source: read, _orig: { value: 6.6, source: read } } } }).stated.dcKwp._orig, undefined);
  assert.equal(normalizeOffer({ stated: { dcKwp: { value: 6.2, source: user, _orig: { value: "<script>", source: read } } } }).stated.dcKwp._orig, undefined);
  assert.equal(normalizeOffer({ stated: { dcKwp: { value: 6.2, source: user, _orig: { value: 1e12, source: read } } } }).stated.dcKwp._orig, undefined, "out of range like the field itself");
  const txt = normalizeOffer({ seller: { value: "Energo Test", source: user, _orig: { value: "Energo Tes", source: read } } });
  assert.equal(txt.seller._orig.value, "Energo Tes");
  const vat = normalizeOffer({ vatIncluded: { value: false, source: user, _orig: { value: true, source: read } } });
  assert.equal(vat.vatIncluded._orig.value, true);
  const sc = normalizeOffer({ scope: { permits: { status: "excluded", source: user, _orig: { status: "included", source: read } }, meter: { status: "not_stated", source: null, _orig: { status: "included", source: read } } } }).scope;
  assert.deepEqual(sc.permits._orig, { status: "included", source: read });
  assert.equal(sc.meter.source.kind, "user"); assert.equal(sc.meter._orig.status, "included");
  assert.equal(normalizeOffer({ scope: { permits: { status: "excluded", source: user, _orig: { status: "maybe", source: read } } } }).scope.permits._orig, undefined);
  assert.equal(normalizeOffer(normalizeOffer({ stated: { dcKwp: { value: 6.2, source: user, _orig: { value: 6.6, source: read } } } })).stated.dcKwp._orig.value, 6.6, "cleaning twice keeps it");
});

test("the reader that read the offer is named, short and clean, and only when there was one", () => {
  assert.deepEqual(normalizeOffer({ reader: { model: "claude-x", prompt: "2026-12-11.1", extra: 1 } }).reader, { model: "claude-x", prompt: "2026-12-11.1" });
  assert.equal(normalizeOffer({}).reader, undefined, "typed by hand: no reader key at all");
  assert.equal(normalizeOffer({ reader: { prompt: "x" } }).reader, undefined, "no model, no reader");
  assert.equal(normalizeOffer({ reader: "claude" }).reader, undefined);
  assert.ok(normalizeOffer({ reader: { model: "m".repeat(500) } }).reader.model.length <= 60);
});

// ---------- several documents (Phase 2)

test("an offer without the parts of several documents is exactly what it was: no empty documents, layout, place or datasheets", () => {
  const o = normalizeOffer(emptyOffer());
  for (const k of ["documents", "layout", "siteLocality", "datasheets"]) assert.equal(k in o, false, k);
  assert.equal("doc" in normalizeOffer({ stated: { dcKwp: { value: 6.6, source: { kind: "proposal", page: 1, quote: "6,6 kWp", check: "verified" } } } }).stated.dcKwp.source, false);
});

test("the documents of a check are kept as what they are, never what they contain, and only with sane ids", () => {
  const sha = "0123456789abcdef".repeat(4);
  const o = normalizeOffer({ documents: [
    { id: "D1", role: "offer", name: "oferta.pdf", kind: "pdf", mode: "text", sha256: sha, pages: 3, read: true, text: "the whole offer" },
    { id: "D1", role: "datasheet", name: "dup" }, { id: "X9", role: "offer" }, { id: "D2", role: "boss", kind: "exe", sha256: "nothex", pages: -1 },
  ] });
  assert.deepEqual(o.documents, [
    { id: "D1", role: "offer", name: "oferta.pdf", kind: "pdf", mode: "text", sha256: sha, pages: 3, read: true },
    { id: "D2", role: "other", name: "", kind: "pdf", mode: "text", sha256: null, pages: 0, read: false },
  ]);
});

test("a reading names its document; a typed value never does", () => {
  const o = normalizeOffer({ stated: {
    dcKwp: { value: 6.6, source: { kind: "proposal", page: 1, quote: "6,6 kWp", check: "verified", doc: "D2" } },
    acKw: { value: 6, source: { kind: "user", doc: "D2" } },
    priceTotal: { value: 1, source: { kind: "scan", page: 1, check: "scan", doc: "D99" } },
  } });
  assert.equal(o.stated.dcKwp.source.doc, "D2");
  assert.equal("doc" in o.stated.acKw.source, false);
  assert.equal("doc" in o.stated.priceTotal.source, false);
});

test("readings that disagree are kept only as readings (two to four), made safe like the value itself", () => {
  const r = (v, doc) => ({ value: v, source: { kind: "proposal", page: 1, quote: String(v), check: "verified", doc } });
  const o = normalizeOffer({
    stated: { priceTotal: { value: null, conflict: [r(72967.2, "D1"), r(74067.2, "D2"), { value: 5, source: { kind: "user" } }, r(-3, "D3")] } },
    seller: { value: null, conflict: [{ value: "SolarTech", source: { kind: "proposal", doc: "D1" } }, { value: "SunTech", source: { kind: "scan", doc: "D2" } }] },
    vatIncluded: { value: null, conflict: [{ value: true, source: { kind: "proposal" } }, { value: false, source: { kind: "proposal" } }] },
    claims: { annualKwh: { value: 8300, conflict: [r(8300, "D1")] } },
  });
  assert.deepEqual(o.stated.priceTotal.conflict.map((c) => [c.value, c.source.doc]), [[72967.2, "D1"], [74067.2, "D2"]], "a typed value and a value out of range are not readings");
  assert.deepEqual(o.seller.conflict.map((c) => c.value), ["SolarTech", "SunTech"]);
  assert.deepEqual(o.vatIncluded.conflict.map((c) => c.value), [true, false]);
  assert.equal("conflict" in o.claims.annualKwh, false, "one reading is no conflict");
});

test("datasheet readings keep only the values of their kind, within what that kind can be", () => {
  const f = (v) => ({ value: v, source: { kind: "proposal", page: 1, quote: String(v), check: "verified", doc: "D3" } });
  const o = normalizeOffer({ datasheets: [
    { doc: "D3", kind: "module", maker: "Exemplu", model: "EX-550M<script>", models: ["EX-540M", "EX-550M"], values: { vocV: f(49.9), tcVoc: f(-0.27), acKw: f(6), iscA: f(400) }, units: { tcVoc: "%/°C", tcIsc: "furlongs" } },
    { doc: "D3", kind: "toaster", values: {} },
  ] });
  assert.equal(o.datasheets.length, 1);
  const s = o.datasheets[0];
  assert.deepEqual([s.doc, s.kind, s.model, s.models], ["D3", "module", "EX-550M script", ["EX-540M", "EX-550M"]]);
  assert.equal(s.values.vocV.value, 49.9);
  assert.equal(s.values.tcVoc.value, -0.27);
  assert.equal(s.values.iscA.value, null, "400 A is not a panel's current");
  assert.equal("acKw" in s.values, false, "an inverter's value is not a panel's");
  assert.deepEqual(s.units, { tcVoc: "%/°C", tcIsc: "none", tcPmax: "none" });
});

test("the place and the string layout are kept only when the offer prints them", () => {
  const o = normalizeOffer({ siteLocality: { value: "Ialoveni", source: { kind: "proposal", page: 1, quote: "Ialoveni", check: "verified" } }, layout: { modulesPerString: { value: 12 }, phases: { value: 7 } } });
  assert.equal(o.siteLocality.value, "Ialoveni");
  assert.equal(o.layout.modulesPerString.value, 12);
  assert.equal(o.layout.phases.value, null, "7 phases is no inverter's");
});
