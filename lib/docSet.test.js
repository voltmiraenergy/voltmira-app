import { test } from "node:test";
import assert from "node:assert/strict";
import { sha256Hex, guessRole, specPages, admit, nextId, readingOrder, markCounts } from "./docSet.js";
import { MOCK_TEXT } from "./offerMock.js";
import { SHEET_TEXT_1, SHEET_TEXT_2 } from "./datasheetMock.js";
import { MAX_DOCS } from "./offerModel.js";

test("a file's fingerprint is the SHA-256 of its bytes", async () => {
  assert.equal(await sha256Hex(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal((await sha256Hex(new Uint8Array(0))).length, 64);
});

test("the same file added twice is refused, naming the first; no more than the limit; ids are reused once free", () => {
  const list = [{ id: "D1", name: "oferta.pdf", sha256: "a".repeat(64) }, { id: "D3", name: "fisa.pdf", sha256: "c".repeat(64) }];
  assert.deepEqual(admit(list, { name: "copie.pdf", sha256: "a".repeat(64) }), { ok: false, code: "duplicate", of: "oferta.pdf" });
  assert.deepEqual(admit(list, { name: "anexa.xlsx", sha256: "b".repeat(64) }), { ok: true, id: "D2" });
  assert.equal(nextId([]), "D1");
  const full = Array.from({ length: MAX_DOCS }, (_, i) => ({ id: "D" + (i + 1), name: "f" + i, sha256: String(i).repeat(64).slice(0, 64) }));
  assert.deepEqual(admit(full, { name: "x", sha256: "f".repeat(64) }), { ok: false, code: "too_many_docs" });
});

test("a document's role is guessed from its words: an offer, a datasheet, a bill", () => {
  assert.equal(guessRole({ pages: [{ text: MOCK_TEXT }] }), "offer");
  assert.equal(guessRole({ pages: [{ text: SHEET_TEXT_1 }, { text: SHEET_TEXT_2 }], taken: ["offer"] }), "datasheet");
  assert.equal(guessRole({ pages: [{ text: "FACTURA fiscala. Perioada de facturare 01.10-31.10. Locul de consum: ... Cod client 12345. Index contor 4521. Total de plata 812 lei" }] }), "bill");
  assert.equal(guessRole({ pages: [{ text: "СЧЕТ. Расчетный период октябрь. Лицевой счет 123. Показания счетчика 4521" }] }), "bill");
  assert.equal(guessRole({ pages: [{ text: "КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ. Итого: 100 000 лей" }] }), "offer");
});

test("a photo has no text: its name helps, else the first document is taken as the offer", () => {
  assert.equal(guessRole({ name: "IMG_2041.jpg" }), "offer");
  assert.equal(guessRole({ name: "IMG_2042.jpg", taken: ["offer"] }), "other");
  assert.equal(guessRole({ name: "datasheet_panou.jpg", taken: ["offer"] }), "datasheet");
  assert.equal(guessRole({ name: "factura_octombrie.jpg", taken: ["offer"] }), "other", "one word is not enough for a bill: it stays out until the person says what it is");
});

test("short marks are whole words: \"impozit\" is not Imp, \"Iscusit\" is not Isc", () => {
  assert.equal(markCounts("impozit pe venit, Iscusit SRL").datasheet, 0);
  assert.equal(markCounts("Voc 49.9 V, Isc 13.98 A, NOCT 45").datasheet, 3);
});

test("the pages of an offer that print technical data are found, so they are read for the equipment too", () => {
  assert.deepEqual(specPages([{ n: 1, text: MOCK_TEXT }, { n: 2, text: SHEET_TEXT_1 }, { n: 3, text: SHEET_TEXT_2 }]), [2, 3]);
  assert.deepEqual(specPages([{ n: 1, text: MOCK_TEXT }]), []);
});

test("offers are read first (the first is the main one), then datasheets; bills and other documents are not read", () => {
  const list = [{ id: "D1", role: "datasheet" }, { id: "D2", role: "bill" }, { id: "D3", role: "offer" }, { id: "D4", role: "offer" }, { id: "D5", role: "other" }];
  assert.deepEqual(readingOrder(list).map((d) => d.id), ["D3", "D4", "D1"]);
});
