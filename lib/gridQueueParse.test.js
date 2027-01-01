import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { getDocumentProxy, extractTextItems } from "unpdf";
import { readTable, splitLines, latestDate, techOf, pointOf, readApproval, readWaiting, overloads, REGISTER_COLS, WAITING_COLS } from "./gridQueueParse.js";
import { placeOf, buildSnapshot, snapshotProblems, snapshotDiff, snapshotFile } from "./gridQueueSnapshot.js";

/** A table drawn the way the operator's are: every cell centred both ways over its lines. */
async function pdfOf(title, cols, pages) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  pages.forEach((rows, n) => {
    const page = doc.addPage([842, 595]);
    const cell = (x, y, w, lines) => lines.forEach((t, i) => page.drawText(t, { x: x + (w - font.widthOfTextAtSize(t, 7)) / 2, y: y + ((lines.length - 1) / 2 - i) * 9, size: 7, font }));
    const draw = (y, cells) => { let x = 20; cells.forEach((c, i) => { cell(x, y, cols[i][1], c); x += cols[i][1]; }); };
    if (n === 0) { page.drawText(title, { x: 200, y: 570, size: 10, font }); draw(535, cols.map(([h]) => h)); }
    rows.forEach((r, i) => draw(480 - i * 45, r));
  });
  return (await extractTextItems(await getDocumentProxy(await doc.save()))).items;
}
const REG = [[["Nr."], 25], [["Nr. AR"], 60], [["Data", "emiterii"], 55], [["Data", "expirarii AR"], 60], [["AR extins", "(Da/Nu)"], 50], [["Data", "expirarii AR", "dupa extindere"], 65], [["Locatia"], 90], [["Adresa punctului", "de racordare"], 120], [["Tipul", "centralei"], 90],
  [["Capacitate", "MW"], 50], [["Unom,", "kV"], 40], [["Solicitant"], 90]];

test("a register drawn as a centred table is read back cell by cell, over two pages", async () => {
  const items = await pdfOf("Registrul de evidenta a avizelor de racordare 30.12.2026", REG, [[
    [["1"], ["46-53/526", "din 14.03.23"], ["14.03.2023"], ["14.03.2025"], ["Da"], ["07.08.2028"], ["sat. Cioburciu,", "r-nul Stefan Voda"], ["ID-10 kV existenta", "din cadrul", "SE Cioburciu 35/10 kV"], ["CEF cu instalatie", "de stocare"], ["3,5"], ["10"], ["Firma Unu SRL"]],
    [["2"], ["AR6G2024"], ["25.04.2024"], ["25.04.2027"], ["Nu"], ["-"], ["or. Causeni"], ["LEA 110 kV Causeni - Cimislia"], ["CEE"], ["50"], ["110"], ["Firma Doi SRL", "*conditii flexibile"]],
  ], [
    [["3"], ["AR7"], ["01.05.2024"], ["01.05.2027"], ["Nu"], ["-"], ["sat. Olanesti"], ["SE Olanesti 110/35/10 kV"], ["CEF"], ["0"], ["35"], ["Ion Exemplu"]],
  ]]);
  const { title, rows } = readTable(items, REGISTER_COLS);
  assert.equal(latestDate(title), "2026-12-30");
  const got = rows.map(readApproval);
  assert.deepEqual(got.map((r) => r.bad), [[], [], []]);
  assert.deepEqual(got.map((r) => [r.no, r.ref, r.issued, r.until, r.mw, r.kv, r.pt, r.ptKind, r.tech.join("+"), r.flex]), [
    [1, "46-53/526", "2023-03-14", "2028-08-07", 3.5, 10, "Cioburciu", "sub", "pv+bess", false],
    [2, "AR6G2024", "2024-04-25", "2027-04-25", 50, 110, "Causeni - Cimislia", "line", "wind", true],
    [3, "AR7", "2024-05-01", "2027-05-01", 0, 35, "Olanesti", "sub", "pv", false],
  ]);
  // who applied is never carried on
  assert.ok(!/Firma|Exemplu/.test(JSON.stringify(got)));
});

test("a list whose headings changed is refused, not half read", () => {
  const items = [["Nr.", 10, 90], ["Altceva", 60, 90], ["1", 12, 50], ["x", 60, 50]].map(([str, x, y]) => ({ str, x, y, width: 8, fontSize: 7 }));
  assert.throws(() => readTable([items], REGISTER_COLS), /headings not found/);
  assert.equal(WAITING_COLS.length, 9);
});

test("lines go to the row they are centred on", () => {
  const L = (...ys) => ys.map((y) => ({ y, text: "l" + y }));
  assert.deepEqual(splitLines(L(109, 100, 91, 50), [100, 50]), ["l109 l100 l91", "l50"]);
});

test("dates, types and points as the lists print them", () => {
  assert.equal(latestDate("14.03.25 si 7.08.2028"), "2028-08-07");
  assert.equal(latestDate("fara"), "");
  assert.deepEqual(techOf("Motoare cu ardere interna"), ["engine"]);
  assert.deepEqual(pointOf("ID-110 kV din cadrul SE Etulia 1 110/10 kV"), { kind: "sub", name: "Etulia 1" });
  assert.deepEqual(overloads("Supraîncărcarea LEA 110 kV A – B, supraîncărcarea AT C"), ["LEA 110 kV A - B", "AT C"]);
  const w = readWaiting({ no: "4", who: "Firma Trei SRL", asked: "03.08.2026", place: "sat. Tochile-Raducani", mw: "20", prio: "I", tech: "CEF", point: "ID-110 kV din SE Sipoteni", why: "Supraîncărcarea AT Straseni" });
  assert.deepEqual([w.asked, w.mw, w.pt, w.why, w.bad], ["2026-08-03", 20, "Sipoteni", ["AT Straseni"], []]);
  assert.ok(!/Firma/.test(JSON.stringify(w)));
});

test("a place is the village in the district printed, a near spelling of it, or the substation", () => {
  assert.deepEqual([placeOf("sat. Cioburciu, r-nul Stefan Voda").name, placeOf("sat. Cioburciu, r-nul Stefan Voda").how], ["Cioburciu", "exact"]);
  assert.equal(placeOf("sat. Gura Galbena, r-nul Cimislia").how, "spelling");
  assert.equal(placeOf("sat. Nicaieri", ""), null);
});

test("a badly read list cannot replace a good one", () => {
  const rows = (n, x = {}) => Array.from({ length: n }, (_, i) => ({ no: i + 1, ref: "r" + i, issued: "2026-01-01", until: "2027-01-01", tech: ["pv"], mw: 1, kv: 10, pt: "Cioburciu", ptKind: "sub", flex: false, place: "sat. Cioburciu, r-nul Stefan Voda", bad: [], ...x }));
  const make = (list, asOf = "2026-12-30") => buildSnapshot({ register: { asOf, url: "u" }, waitlist: { asOf: "2026-12-11", url: "u" }, approvals: list, waiting: [] }).snapshot;
  const good = make(rows(30));
  assert.deepEqual(snapshotProblems(good), []);
  assert.ok(snapshotProblems(make(rows(5))).length);
  assert.ok(snapshotProblems(make(rows(30), "")).length);
  assert.ok(snapshotProblems(make(rows(30), "2026-11-01"), good).some((x) => /older/.test(x)));
  assert.ok(snapshotProblems(make(rows(30).filter((r) => r.no !== 7))).some((x) => /follow/.test(x)));
  assert.equal(snapshotDiff(make(rows(31)), good).added.length, 1);
  assert.match(snapshotFile(good), /export const MD_GRID_QUEUE = \{/);
});
