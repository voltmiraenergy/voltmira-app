import { test } from "node:test";
import assert from "node:assert/strict";
import { letterParts, letterText, letterBlocks, letterFile, letterOperator, slug } from "./gridLetter.js";
import { buildDocx, docxText } from "./docx.js";
import { normalizePlant } from "./plantFinance.js";

const SUB = { id: "s1", kind: "sub", cls: "110", classes: ["110"], name: "Olănești", kv: [110, 10], lat: 46.5, lon: 29.93, km: 3.1, operator: "" };
const plant = (x = {}) => normalizePlant({ id: "a", name: "Parc Sud", borrower: "Parc Sud SRL", locality: "Olănești", lat: 46.52, lon: 29.9, solar: { mwp: 12, acMw: 10 }, bess: { mw: 5, mwh: 10 },
  grid: { at: { lat: 46.52, lon: 29.9 }, fetched: "2027-01-01", substations: [SUB], lines: [], paths: [], choice: { kind: "sub", id: "s1", cls: "110" } }, ...x });
const TODAY = "2027-01-01";
const QUEUE = { approved: { n: 2, mw: 30.5 }, waiting: { n: 1, mw: 20 }, asOf: "2026-12-30", waitAsOf: "2026-12-11" };

test("the letter carries the plant's own figures, in Romanian and in English", () => {
  for (const lang of ["ro", "en"]) {
    const p = letterParts({ pl: plant(), lang, operator: "Î.S. Moldelectrica", queue: QUEUE, today: TODAY });
    const t = letterText(p);
    for (const x of ["Parc Sud SRL", "12 MWp", "46.52000 N, 29.90000 E", "Olănești", "110 kV", "Moldelectrica", lang === "ro" ? "30,5 MW" : "30.5 MW"]) assert.ok(t.includes(x), `${lang}: ${x}`);
    assert.match(t, lang === "ro" ? /nu cererea pentru/ : /not the application/);
    // the contact lines and the signature are always the client's to write
    assert.deepEqual(p.missing, ["contact"]);
    assert.ok(!/\{\w+\}|undefined|NaN|[—–·]/.test(t), t);
  }
});

test("what the plant does not say is left in brackets and listed, never guessed", () => {
  const p = letterParts({ pl: plant({ name: "", borrower: "", lat: null, lon: null, locality: "", solar: { mwp: 12 }, grid: null }), lang: "ro", today: TODAY });
  for (const m of ["sender", "name", "site", "power", "point", "contact"]) assert.ok(p.missing.includes(m), m);
  assert.match(letterText(p), /\[punctul de racordare\]/);
  // the company of the account stands in when the plant names no borrower
  assert.ok(letterText(letterParts({ pl: plant({ borrower: "" }), company: "Firma Mea SRL", today: TODAY })).includes("De la: Firma Mea SRL"));
});

test("the nearest point the app falls back to is not presented as the client's choice", () => {
  const pl = plant();
  const p = letterParts({ pl: { ...pl, grid: { ...pl.grid, choice: null } }, queue: QUEUE, today: TODAY });
  assert.ok(p.missing.includes("point"));
  assert.ok(!letterText(p).includes("registrul din"));
});

test("the question about the battery is asked only for a plant that has one", () => {
  const n = (pl) => letterParts({ pl, lang: "en", today: TODAY }).blocks.find((b) => b.kind === "num").items.length;
  assert.equal(n(plant()) - n(plant({ bess: null })), 1);
});

test("the text in the box, edits included, becomes the Word document line for line", () => {
  const text = letterText(letterParts({ pl: plant(), lang: "ro", today: TODAY })).replace("Bună ziua,", "Stimate domn,");
  const words = docxText(buildDocx(letterBlocks(text), { title: "x" }));
  for (const line of text.split("\n").filter((l) => l.trim())) assert.ok(words.includes(line.replace(/^- /, "")), line);
});

test("who it goes to, and the file's name", () => {
  assert.equal(letterOperator(plant()), "Î.S. Moldelectrica");
  assert.equal(letterOperator(plant({ lat: 45.65, lon: 25.6 })), "");
  assert.equal(letterFile("Parc Ștefan Vodă / 2", "ro"), "scrisoare-operator-parc-stefan-voda-2.docx");
  assert.equal(slug(""), "plant");
});
