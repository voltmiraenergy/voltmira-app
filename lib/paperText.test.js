import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paperBlocks, paperCss, twoCols } from "./paperText.js";
import { buildServiceContract, buildCommissioningAct } from "./legalDocs.js";

const given = { companyLegalName: "SOLARTECH INSTAL SRL", companyRegNo: "1019600045678", companyAddress: "bd. Ștefan cel Mare 162", companyIban: "MD24AG000225100013104168", clientName: "Andrei Rusu", clientAddress: "Str. Alba Iulia 75", systemKw: 7.82, price: 265320, currency: "MDL", hasBattery: true, battKwh: 10, warrantyYears: 5 };
// every word of a block, in reading order: a signature block is read line by line, as it was typed
const wordsOf = (b) => (b.t === "kv" ? `${b.k}: ${b.v}` : b.t === "li" ? `${b.mark} ${b.text}` : b.t === "gap" ? "" : b.t === "sign" ? b.left.map((l, i) => `${l.text} ${b.right[i].text}`).join(" ") : b.text);
const flat = (s) => s.replace(/\s+/g, " ").trim();

test("not a word is changed, added or left out", () => {
  for (const text of [buildServiceContract(given), buildCommissioningAct(given), buildServiceContract({}), buildCommissioningAct({ ...given, locale: "uk" }), buildServiceContract({ ...given, locale: "uk" }), "Un text scris de mână,\nfără titlu.\n\n1) primul\n2) al doilea"]) {
    assert.equal(flat(paperBlocks(text).map(wordsOf).join(" ")), flat(text));
  }
});

test("the contract is read as a paper: title, number, parties, articles, signatures", () => {
  const b = paperBlocks(buildServiceContract(given));
  assert.equal(b[0].t, "title");
  assert.equal(b[1].t, "meta");
  assert.deepEqual(b.filter((x) => x.t === "h").map((x) => x.text.split(":")[0]), ["PĂRȚILE CONTRACTANTE", "ART. 1", "ART. 2", "ART. 3", "ART. 4", "ART. 5", "ART. 6"]);
  assert.deepEqual(b.find((x) => x.t === "kv"), { t: "kv", k: "PRESTATOR", v: "SOLARTECH INSTAL SRL" });
  const sign = b[b.length - 1];
  assert.equal(sign.t, "sign");
  assert.deepEqual(sign.left.map((l) => (l.rule ? "line" : l.text)), ["PRESTATOR,", "SOLARTECH INSTAL SRL", "line", "(semnătură)"]);
  assert.deepEqual(sign.right.map((l) => (l.rule ? "line" : l.text)), ["BENEFICIAR,", "Andrei Rusu", "line", "(semnătură)"]);
});

test("the act's findings are a list, its last lines the two signatures", () => {
  const b = paperBlocks(buildCommissioningAct(given));
  assert.deepEqual(b.filter((x) => x.t === "li").map((x) => x.mark), ["-", "-", "-", "1.", "2.", "3.", "4."]);
  assert.equal(b[b.length - 1].t, "sign");
});

test("a paper saved before, with its columns set by hand, reads the same way", () => {
  const b = paperBlocks("CONTRACT\n\nPRESTATOR,                                          BENEFICIAR,\nABC SRL                          Ion Popescu\n\n_________________                                    _________________\n(semnătură)                                           (semnătură)");
  assert.deepEqual(b.map((x) => x.t), ["title", "gap", "sign"]);
  assert.deepEqual(b[2].right.map((l) => l.text), ["BENEFICIAR,", "Ion Popescu", "_________________", "(semnătură)"]);
});

test("nothing at all is nothing at all", () => {
  assert.deepEqual(paperBlocks(""), []);
  assert.deepEqual(paperBlocks(null), []);
});

test("a long name still keeps the columns apart", () => {
  assert.match(twoCols("x".repeat(60), "B"), /^x{60} {5,}B$/);
  assert.equal(twoCols("A", "B").indexOf("B"), twoCols("AAAA", "B").indexOf("B"));
});

test("every style names its scope, so the print route is sent all of them", () => {
  for (const line of paperCss(".ld-print-doc").split("\n")) assert.match(line, /^\.ld-print-doc[ {]/);
  const modal = readFileSync(new URL("../app/(app)/projects/[id]/LegalDocsModal.jsx", import.meta.url), "utf8");
  assert.match(modal, /paperCss\("\.ld-print-doc"\)/);
});
