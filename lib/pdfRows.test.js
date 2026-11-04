import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocumentProxy, extractTextItems } from "unpdf";
import { rowsFromItems, pageTextFromItems } from "./pdfRows.js";

const it = (str, x, y, extra = {}) => ({ str, x, y, width: str.length * 5.5, height: 11, fontSize: 11, hasEOL: false, ...extra });

test("cells in a row are joined left to right, with a separator where the gap is wide", () => {
  const items = [it("Total", 420, 700), it("Item", 40, 700), it("Qty", 250, 700), it("Unit price", 320, 700)];   // stored out of order
  assert.deepEqual(rowsFromItems(items), ["Item | Qty | Unit price | Total"]);
});

test("words of one phrase are joined with a space, pieces of one word with none", () => {
  const items = [it("Panou", 40, 700), it("fotovoltaic", 40 + 5 * 5.5 + 3, 700), it("550", 40 + 16 * 5.5 + 6, 700), it("W", 40 + 19 * 5.5 + 6 + 0.2, 700, { width: 5.5 })];
  assert.deepEqual(rowsFromItems(items), ["Panou fotovoltaic 550W"]);
});

test("rows come out top to bottom, a slightly raised piece stays in its row, empty pieces are ignored", () => {
  const items = [it("Row two", 40, 600), it("Row one", 40, 700), it("2", 79, 703.5, { fontSize: 7, height: 7, width: 4 }), it("   ", 300, 700), it("", 310, 700)];
  assert.deepEqual(rowsFromItems(items), ["Row one2", "Row two"]);
});

test("Romanian and Russian text passes through untouched", () => {
  const items = [it("Preț total:", 40, 700), it("28 006", 104, 700), it("lei", 140, 700), it("Гарантия: 12 лет", 40, 680)];
  assert.deepEqual(rowsFromItems(items), ["Preț total: 28 006 lei", "Гарантия: 12 лет"]);
});

test("nothing in, nothing out", () => {
  assert.deepEqual(rowsFromItems([]), []);
  assert.deepEqual(rowsFromItems(null), []);
  assert.deepEqual(rowsFromItems([{ str: "x" }, { x: 1, y: 2 }]), []);
});

test("a real PDF table is read back row by row", async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const cell = (s, x, y) => page.drawText(s, { x, y, size: 11, font });
  const table = [["Item", "Qty", "Unit price", "Total"], ["Solar panel 550 W", "12", "1150.50", "13806.00"], ["Hybrid inverter 6 kW", "1", "14200.00", "14200.00"]];
  table.forEach((row, r) => [40, 250, 320, 430].forEach((x, c) => cell(row[c], x, 780 - r * 18)));
  cell("Total price including VAT: 28006 lei", 40, 700);
  const pdf = await getDocumentProxy(new Uint8Array(await doc.save()));
  const { items } = await extractTextItems(pdf);
  assert.deepEqual(rowsFromItems(items[0]), [
    "Item | Qty | Unit price | Total",
    "Solar panel 550 W | 12 | 1150.50 | 13806.00",
    "Hybrid inverter 6 kW | 1 | 14200.00 | 14200.00",
    "Total price including VAT: 28006 lei",
  ]);
  assert.equal(pageTextFromItems(items[0]).split("\n").length, 4);
});
