import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeReadings, mergeField, crossCheck, mergeSheets, same, modelKey } from "./docMerge.js";
import { mockOffer } from "./offerMock.js";
import { mockDatasheet } from "./datasheetMock.js";
import { fieldSummary, fieldState } from "./fieldState.js";
import { normalizeOffer } from "./offerModel.js";
import { assessOffer } from "./assessOffer.js";

const clone = (o) => JSON.parse(JSON.stringify(o));
const DOCS = [
  { id: "D1", role: "offer", name: "oferta.pdf", kind: "pdf", mode: "text", sha256: "a".repeat(64), pages: 1, read: true },
  { id: "D2", role: "offer", name: "anexa.xlsx", kind: "xlsx", mode: "text", sha256: "b".repeat(64), pages: 1, read: true },
  { id: "D3", role: "datasheet", name: "fisa.pdf", kind: "pdf", mode: "text", sha256: "c".repeat(64), pages: 2, read: true },
];
const main = () => ({ doc: "D1", ...mockOffer("oferta.pdf", "pdf", { doc: "D1" }) });
const annex = () => ({ doc: "D2", ...mockOffer("anexa.xlsx", "xlsx", { doc: "D2", variant: 1 }) });
const sheet = () => ({ doc: "D3", ...mockDatasheet({ doc: "D3" }) });
const read = (v, doc = "D1") => ({ value: v, source: { kind: "proposal", page: 1, label: "", quote: String(v), check: "verified", doc }, confirmed: false });

test("two documents that disagree leave the value empty, with both readings, for the person to choose", () => {
  const m = mergeReadings({ documents: DOCS, offers: [main(), annex()] });
  const p = m.offer.stated.priceTotal;
  assert.equal(p.value, null, "nothing is picked for the person");
  assert.deepEqual(p.conflict.map((c) => [c.value, c.source.doc, c.source.check]), [[72967.2, "D1", "verified"], [74067.2, "D2", "verified"]]);
  assert.equal(fieldState(p), "conflicting");
  assert.deepEqual(fieldSummary(m.offer).conflicting, ["stated.priceTotal"]);
  assert.equal(m.offer.stated.dcKwp.value, 6.6, "values the documents agree on are kept");
  assert.equal(m.offer.stated.dcKwp.conflict, undefined);
  assert.equal(m.offer.documents.length, 3);
});

test("an empty value is never a conflict; the second document fills what the main one does not say", () => {
  const a = main(), b = annex();
  a.offer.claims.paybackYears = { value: null, source: { kind: null, page: null, label: "", quote: "", check: null }, confirmed: false };
  const m = mergeReadings({ documents: DOCS, offers: [a, b] });
  assert.deepEqual([m.offer.claims.paybackYears.value, m.offer.claims.paybackYears.source.doc], [4.9, "D2"]);
});

test("numbers within a tenth of a percent, and company names in another legal form, are the same", () => {
  assert.equal(same(72967.2, 72967), true);
  assert.equal(same(6.6, 6.66), false);
  assert.equal(same(87.4, 87), false);
  assert.equal(same("SolarTech Exemplu SRL", "S.R.L. Solartech  Exemplu"), true);
  assert.equal(same("ООО СолартехСервис", "СолартехСервис ООО"), true);
  assert.equal(same("SolarTech", "SunTech"), false);
  assert.equal(same(true, false), false);
  assert.equal(mergeField(read(10), read(10.005, "D2")).conflict, undefined);
  assert.equal(mergeField(read(10), read(12, "D2")).conflict.length, 2);
});

test("a third reading joins the conflict once, and at most four readings are kept", () => {
  let f = mergeField(read(1), read(2, "D2"));
  f = mergeField(f, read(2, "D3"));
  assert.equal(f.conflict.length, 2, "a reading already there is not added twice");
  for (const [v, d] of [[3, "D3"], [4, "D4"], [5, "D5"]]) f = mergeField(f, read(v, d));
  assert.equal(f.conflict.length, 4);
});

test("the lines come from the main document; the annex's own line warnings are not shown, since its lines are not used", () => {
  const m = mergeReadings({ documents: DOCS, offers: [main(), annex()] });
  assert.equal(m.offer.lines.length, 5);
  assert.ok(m.offer.lines.every((l) => l.quantity.source.doc === "D1"));
  assert.deepEqual(m.flags.filter((f) => f.code === "line_math").map((f) => f.doc), ["D1"]);
  const a = main(); a.offer.lines = []; a.flags = a.flags.filter((f) => !f.line);
  const m2 = mergeReadings({ documents: DOCS, offers: [a, annex()] });
  assert.equal(m2.offer.lines[0].quantity.source.doc, "D2", "the main document has no lines: the annex's are used");
  assert.deepEqual(m2.flags.filter((f) => f.code === "line_math").map((f) => f.doc), ["D2"]);
});

test("one document says included, another excluded: the item is not stated until the person picks", () => {
  const a = main(), b = annex();
  b.offer.scope.grid_application = { status: "included", source: { kind: "proposal", page: 1, label: "", quote: "Include: aviz de racordare", check: "verified", doc: "D2" } };
  const m = mergeReadings({ documents: DOCS, offers: [a, b] });
  const g = m.offer.scope.grid_application;
  assert.equal(g.status, "not_stated");
  assert.deepEqual(g.conflict.map((c) => [c.status, c.source.doc]), [["excluded", "D1"], ["included", "D2"]]);
  assert.ok(fieldSummary(m.offer).conflicting.includes("scope.grid_application"));
});

test("a datasheet for a model the offer does not name is said; a datasheet that differs from the offer is said, never corrected", () => {
  const m = mergeReadings({ documents: DOCS, offers: [main()], sheets: [sheet()] });
  assert.deepEqual(m.flags.filter((f) => f.code === "model_not_in_offer").map((f) => [f.kind, f.doc, f.model]), [["module", "D3", "EX-550M"], ["inverter", "D3", "EH-6K"]]);
  assert.equal(m.offer.datasheets.length, 2);
  assert.equal(m.offer.datasheets[0].values.vocV.source.doc, "D3");
  const o = clone(m.offer);
  o.lines[0].model = "EX-545M"; o.lines[0].unitRating.value = 545;
  assert.deepEqual(crossCheck(o, o.datasheets[0]).map((f) => [f.code, f.model, f.offerModel]), [["sheet_other_column", "EX-550M", "EX-545M"]],
    "the sheet covers EX-545M but was read for EX-550M: said, and no difference of power is claimed from another column");
  o.lines[0].model = "ZZ-999";
  assert.deepEqual(crossCheck(o, o.datasheets[0]).map((f) => f.code), ["sheet_other_model"]);
  o.lines[0].model = ""; o.lines[0].unitRating.value = 450;
  assert.deepEqual(crossCheck(o, o.datasheets[0]).map((f) => f.code), ["model_not_in_offer", "sheet_differs"], "no model named, one panel line, another power: both said");
  o.lines[0].model = "EX 550 M"; o.lines[0].unitRating.value = 555;
  const diff = crossCheck(o, o.datasheets[0]);
  assert.deepEqual(diff.map((f) => [f.code, f.line, f.offer, f.sheet, f.unit]), [["sheet_differs", "L1", 555, 550, "W"]]);
  assert.equal(o.lines[0].unitRating.value, 555, "the offer's value is left as it is");
});

test("a datasheet for equipment the offer does not have is said", () => {
  const o = clone(mergeReadings({ documents: DOCS, offers: [main()], sheets: [sheet()] }).offer);
  o.lines = o.lines.filter((l) => l.category !== "inverter");
  assert.deepEqual(crossCheck(o, o.datasheets[1]).map((f) => f.code), ["sheet_not_in_offer"]);
});

test("two readings of the same model are one product, with a conflict where they differ", () => {
  const a = mockDatasheet({ doc: "D3" }).sheets[0];
  const b = clone(mockDatasheet({ doc: "D4" }).sheets[0]);
  b.values.vocV.value = 50.5; b.model = "EX 550M";
  const merged = mergeSheets([a, b]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].values.vocV.value, null);
  assert.deepEqual(merged[0].values.vocV.conflict.map((c) => [c.value, c.source.doc]), [[49.9, "D3"], [50.5, "D4"]]);
  assert.equal(merged[0].values.iscA.value, 13.98);
  assert.equal(modelKey("JAM72S30-550/MR"), modelKey("jam72s30 550 mr"));
});

test("no offer document could be read: nothing to merge", () => {
  assert.equal(mergeReadings({ documents: DOCS, offers: [], sheets: [sheet()] }), null);
});

test("a value nobody chose is not used by any check: the price is missing until the person picks it", () => {
  const m = mergeReadings({ documents: DOCS, offers: [main(), annex()] });
  const confirmed = normalizeOffer(clone(m.offer));
  assert.equal(confirmed.stated.priceTotal.value, null);
  const a = assessOffer({ offer: confirmed, site: { market: "MD" }, use: { kwhYear: 7000 }, sun: null, today: "2026-12-11" }).assessment;
  assert.deepEqual([a.system.price, a.system.priceSource], [null, "conflict"], "the lines' total does not stand in for a total the documents disagree on");
  assert.equal(a.system.dcKwp, 6.6);
  // the person picks the main document's total: the value, its source and the readings that disagreed travel together
  const p = confirmed.stated.priceTotal;
  const picked = normalizeOffer({ ...confirmed, stated: { ...confirmed.stated, priceTotal: { ...p.conflict[0], confirmed: true, conflict: p.conflict } } });
  assert.deepEqual([picked.stated.priceTotal.value, picked.stated.priceTotal.source.doc, picked.stated.priceTotal.conflict.length], [72967.2, "D1", 2]);
  assert.equal(fieldState(picked.stated.priceTotal), "extracted");
});
