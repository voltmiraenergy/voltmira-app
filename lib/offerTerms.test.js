import { test } from "node:test";
import assert from "node:assert/strict";
import { termsFor, cleanOfferTerms, warrantyRows, warrantyTable, inverterFacts, paymentStages, performanceOf, extensionOf } from "./offerTerms.js";
import { autoBom } from "./supplierCatalog.js";

test("the scope: the installer's own lists when saved, else the standard ones in the offer's language", () => {
  const std = termsFor(null, "ro");
  assert.equal(std.standard, true);
  assert.ok(std.include.some((s) => /racordare/.test(s)));
  assert.ok(std.exclude.some((s) => /Schela/.test(s)));
  assert.equal(termsFor(null, "ru").include.length, std.include.length);
  const own = termsFor({ include: ["  Montaj  ", ""], exclude: ["Schela"] }, "ro");
  assert.deepEqual([own.include, own.exclude, own.standard], [["Montaj"], ["Schela"], false]);
  assert.equal(cleanOfferTerms({ include: Array(30).fill("x") }).include.length, 15);
});

test("warranties: only what the catalog verified, the panels' power warranty read from the maker's note, and the installer's work", () => {
  const bom = autoBom(9, 10);
  const rows = warrantyRows(bom, { installYears: 5, company: "SolarTech", lang: "ro" });
  const kinds = rows.map((r) => r[0]);
  assert.ok(kinds.includes("Panouri, produs") && kinds.includes("Invertor") && kinds.includes("Lucrările de montaj"));
  const perf = rows.find((r) => r[0] === "Panouri, putere");
  assert.ok(perf && /^\d+ ani, cel puțin [\d,]+% din putere în anul \d+$/.test(perf[1]), perf?.[1]);
  // a hand-typed product is left out, never guessed
  assert.deepEqual(warrantyRows([{ kind: "panel", brand: "Noname", model: "X1", qty: 10 }], { lang: "ro" }), []);
  assert.deepEqual(performanceOf("30yr performance warranty, 87.4% guaranteed @ yr30"), { years: 30, pct: 87.4, pctYear: 30 });
  assert.deepEqual(extensionOf("extendable to 10/15/20yr (paid)"), { years: 20, paid: true, free: false });
});

test("the inverter: a battery later only on a hybrid, and the maker's app when its name is certain", () => {
  const hyb = inverterFacts(autoBom(9, 10));
  assert.equal(hyb.hybrid, true);
  assert.ok(hyb.app);
  assert.equal(inverterFacts([{ kind: "inverter", brand: "Unknown", model: "Z", qty: 1, spec: "5 kW" }]).hybrid, null);
  assert.equal(inverterFacts([]), null);
  // two different inverters: only what is true of both, never the first one's facts for the other
  const inv = (brand, model) => ({ kind: "inverter", brand, model, qty: 1, spec: "" });
  const both = inverterFacts([inv("Deye", "SUN-12K-SG04LP3-EU"), inv("Huawei", "SUN2000-100KTL-M2")]);
  assert.deepEqual([both.brand, both.hybrid, both.app, both.phases], ["", null, null, 3]);
});

test("the warranty table has a row for each model quoted, and one for a kind given on two lines of the same model", () => {
  const inv = (model, qty = 1) => ({ kind: "inverter", brand: "Huawei", model, qty, spec: "" });
  const of = (...bom) => warrantyTable(bom, { lang: "ro" }).filter((w) => w.by === "maker").map((w) => w.product);
  assert.deepEqual(of(inv("SUN2000-100KTL-M2"), inv("SUN2000-50KTL-M3")), ["Huawei SUN2000-100KTL-M2", "Huawei SUN2000-50KTL-M3"]);
  assert.deepEqual(of(inv("SUN2000-100KTL-M2"), inv("SUN2000-100KTL-M2", 2)), ["Huawei SUN2000-100KTL-M2"]);
  assert.equal(of({ kind: "mounting", brand: "A", model: "Șină", qty: 1 }, { kind: "mounting", brand: "A", model: "Cârlig", qty: 9 }).length, 1);
});

test("payment stages: the job's, else the workspace's, else 50 / 40 / 10", () => {
  assert.deepEqual(paymentStages(null, null).map((s) => s.pct), [50, 40, 10]);
  assert.deepEqual(paymentStages(null, { steps: [{ trigger: "signed", pct: 30 }, { trigger: "install", pct: 70 }] }).map((s) => s.pct), [30, 70]);
});

test("the PDF's warranty table: maker and installer kept apart, a length only where the catalogue verified it", () => {
  const bom = autoBom(9, 10);
  const rows = warrantyTable(bom, { installYears: 5, lang: "ro" });
  const inst = rows.filter((r) => r.by === "installer");
  assert.equal(inst.length, 1, "one installer row");
  assert.equal(rows[rows.length - 1].by, "installer", "the installer's row comes last");
  assert.match(inst[0].len, /5/);
  for (const r of rows.filter((x) => x.by === "maker")) {
    assert.ok(r.product, "each maker row names the product");
    if (r.len != null) assert.match(r.len, /\d/);
  }
  // a model the catalogue does not know: the row is there, the length is left for the contract
  const unknown = warrantyTable([{ kind: "panel", brand: "NoSuchBrand", model: "X-1", qty: 10 }], { lang: "ro" });
  assert.deepEqual(unknown.map((r) => [r.by, r.len]), [["maker", null], ["installer", null]]);
  assert.equal(unknown[0].product, "NoSuchBrand X-1");
  // lines with no quantity, and the installation line itself, never become a maker row
  assert.equal(warrantyTable([{ kind: "panel", brand: "A", model: "B", qty: 0 }, { kind: "install", qty: 1 }]).length, 1);
  assert.equal(warrantyTable(null).length, 1);
  // each language
  for (const lang of ["ro", "ru", "en"]) assert.ok(warrantyTable(bom, { lang }).every((r) => r.what && !/[—·✓]/.test(r.what + (r.len || ""))));
});
