import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { unzipSync } from "fflate";
import { sheetsToPages, readWorkbook, cellText } from "./sheetRows.js";
import { readCsv, detectDelimiter } from "./csvRead.js";
import { makeXlsx, withHiddenSheet, withFormulaCell, bombXlsx, liarXlsx, withMacro } from "./xlsxFixtures.testutil.js";

const readXlsx = createRequire(import.meta.url)("read-excel-file/universal").default;
const deps = { readXlsx, unzipSync };
const OFFER = [["Item", "Qty", "Unit price", "Total"], ["Panou 550 W", 12, 1150.5, 13806], ["Invertor 6 kW", 1, 14200, 14200]];

test("cells are read as a person would: numbers as stored, no floating point noise, dates as days", () => {
  assert.equal(cellText(13806.000000000002), "13806");
  assert.equal(cellText(0.1 + 0.2), "0.3");
  assert.equal(cellText(1150.5), "1150.5");
  assert.equal(cellText(new Date("2026-03-01T00:00:00Z")), "2026-03-01");
  assert.equal(cellText(true), "TRUE");
  assert.equal(cellText(null), "");
  assert.equal(cellText("  Panou \n 550 W  "), "Panou 550 W");
});

test("rows keep their real numbers, blank rows and columns are skipped, each visible sheet is a page", () => {
  const { pages } = sheetsToPages([{ sheet: "Oferta", data: [[], [], [null, "Item", "Qty"], [null, "Panou 550 W", 12], [], [null, "TVA", "20%"]] }]);
  assert.equal(pages.length, 1);
  assert.equal(pages[0].label, "Oferta");
  assert.equal(pages[0].text, "Sheet: Oferta\nR3: Item | Qty\nR4: Panou 550 W | 12\nR6: TVA | 20%");
});

test("a workbook is read from its bytes, stored or deflated, with the sheet name and real row numbers", async () => {
  for (const deflated of [false, true]) {
    const r = await readWorkbook(makeXlsx([{ name: "Oferta", rows: OFFER }], { deflated }), deps);
    assert.equal(r.ok, true);
    assert.equal(r.pages[0].text, "Sheet: Oferta\nR1: Item | Qty | Unit price | Total\nR2: Panou 550 W | 12 | 1150.5 | 13806\nR3: Invertor 6 kW | 1 | 14200 | 14200");
  }
});

test("a hidden sheet is left out and listed, never read into the preview", async () => {
  const r = await readWorkbook(withHiddenSheet([{ name: "Oferta", rows: OFFER }], { rows: [["marja interna 31%"]] }), deps);
  assert.equal(r.ok, true);
  assert.deepEqual(r.pages.map((p) => p.label), ["Oferta"]);
  assert.deepEqual(r.skipped, [{ sheet: "Costuri interne", reason: "hidden" }]);
  assert.equal(JSON.stringify(r).includes("marja"), false);
});

test("a very hidden sheet is left out too", async () => {
  const r = await readWorkbook(withHiddenSheet([{ name: "Oferta", rows: OFFER }], { state: "veryHidden" }), deps);
  assert.deepEqual(r.skipped.map((s) => s.reason), ["hidden"]);
});

test("a formula is never run: the value saved with it is what is read", async () => {
  const r = await readWorkbook(withFormulaCell({ formula: "SUM(1,2)", cached: 999 }), deps);
  assert.match(r.pages[0].text, /Formula \| 999/, "the stored 999, not the 3 the formula would give");
});

test("hostile or broken files are refused with a code, quickly", async () => {
  const t = performance.now();
  assert.deepEqual(await readWorkbook(bombXlsx(60), deps), { ok: false, code: "too_large_inflated" });
  assert.deepEqual(await readWorkbook(withMacro(), deps), { ok: false, code: "has_macros" });
  assert.deepEqual(await readWorkbook(new TextEncoder().encode("%PDF-1.4 not a workbook"), deps), { ok: false, code: "not_xlsx" });
  assert.deepEqual(await readWorkbook(new Uint8Array(0), deps), { ok: false, code: "not_xlsx" });
  assert.deepEqual(await readWorkbook(makeXlsx([{ name: "Oferta", rows: OFFER }]).slice(0, 700), deps), { ok: false, code: "not_xlsx" });
  assert.ok(performance.now() - t < 5000, "refusals do not inflate anything");
});

test("an archive that understates its size yields no usable sheet", async () => {
  const r = await readWorkbook(liarXlsx(20), deps);
  assert.equal(r.ok, false);
});

test("a sheet with nothing readable is an empty result, not a page", async () => {
  assert.deepEqual(await readWorkbook(makeXlsx([{ name: "Gol", rows: [[], []] }]), deps), { ok: false, code: "no_text" });
});

test("a CSV is read with the delimiter it uses", () => {
  assert.equal(detectDelimiter("Item;Qty;Pret\nPanou;12;1150,50\n"), ";");
  assert.equal(detectDelimiter("Item\tQty\nPanou\t12\n"), "\t");
  assert.equal(detectDelimiter("Item,Qty\nPanou,12\n"), ",");
  assert.equal(detectDelimiter("1,150.50 lei\nPanou\n"), ",");
  const r = readCsv(new TextEncoder().encode("Item;Cant;Pret\nPanou 550 W;12;1150,50\n\nInvertor;1;14200\n"));
  assert.equal(r.ok, true);
  assert.equal(r.delimiter, ";");
  assert.equal(r.pages[0].text, "R1: Item | Cant | Pret\nR2: Panou 550 W | 12 | 1150,50\nR4: Invertor | 1 | 14200");
  assert.deepEqual(readCsv(new TextEncoder().encode("\n\n")), { ok: false, code: "no_text" });
});

test("quoted fields with the delimiter inside stay in one cell", () => {
  const r = readCsv(new TextEncoder().encode('Item;Descriere\nPanou;"550 W; monocristalin"\n'));
  assert.equal(r.pages[0].text, "R1: Item | Descriere\nR2: Panou | 550 W; monocristalin");
});
