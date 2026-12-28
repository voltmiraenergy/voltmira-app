import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clientPayments, clientDocsOf, clientDocText, cleanClientDoc, withClientDoc, CLIENT_DOC_MAX } from "./clientPapers.js";
import { buildDocx, docxText } from "./docx.js";
import { ppt } from "../app/p/[code]/text.js";

const TODAY = "2026-12-23";
const tok = (n) => "t".repeat(20) + String(n);
const stage = (o) => ({ seq: 1, trigger: "signed", pct: 50, amount_minor: 6000000, currency: "MDL", status: "planned", paid_minor: 0, pay_token: tok(o.seq || 1), ...o });

test("no stages, or only void ones, show no payments card", () => {
  assert.equal(clientPayments([], TODAY), null);
  assert.equal(clientPayments(null, TODAY), null);
  assert.equal(clientPayments([stage({ status: "void" })], TODAY), null);
});

test("each stage reads as the client should see it, in the job's order", () => {
  const pay = clientPayments([
    stage({ seq: 3, trigger: "grid", pct: 10, amount_minor: 1200000 }),
    stage({ seq: 1, trigger: "signed", pct: 50, status: "paid", paid_minor: 6000000, paid_at: "2026-12-02", invoice_no: "PF-2026-0041", due_on: "2026-12-09", issued_at: "2026-12-02T09:00:00Z" }),
    stage({ seq: 2, trigger: "install", pct: 40, amount_minor: 4800000, status: "issued", invoice_no: "PF-2026-0043", due_on: "2026-12-30" }),
  ], TODAY);
  assert.deepEqual(pay.stages.map((s) => [s.seq, s.state]), [[1, "paid"], [2, "open"], [3, "planned"]]);
  const [first, second, third] = pay.stages;
  assert.deepEqual([first.paidOn, first.invoiceNo, first.url, first.owed], ["2026-12-02", "PF-2026-0041", `/pay/${tok(1)}`, 0]);
  assert.deepEqual([second.dueOn, second.invoiceNo, second.url, second.owed], ["2026-12-30", "PF-2026-0043", `/pay/${tok(2)}`, 4800000]);
  // a stage not invoiced yet has no invoice, no due day and no pay page
  assert.deepEqual([third.invoiceNo, third.dueOn, third.url, third.owed], [null, null, null, 0]);
  assert.deepEqual({ total: pay.total, paid: pay.paid, due: pay.due, later: pay.later, currency: pay.currency },
    { total: 12000000, paid: 6000000, due: 4800000, later: 1200000, currency: "MDL" });
});

test("due soon, overdue and part-paid stages", () => {
  const soon = clientPayments([stage({ status: "issued", due_on: "2026-12-25", invoice_no: "A-1" })], TODAY).stages[0];
  assert.equal(soon.state, "due_soon");
  const late = clientPayments([stage({ status: "issued", due_on: "2026-12-20", invoice_no: "A-1", paid_minor: 2000000 })], TODAY);
  assert.equal(late.stages[0].state, "overdue");
  assert.deepEqual([late.stages[0].paid, late.stages[0].owed, late.paid, late.due], [2000000, 4000000, 2000000, 4000000]);
  // paid in full by payments recorded against it, before its status caught up
  const full = clientPayments([stage({ status: "issued", due_on: "2026-12-20", invoice_no: "A-1", paid_minor: 6000000 })], TODAY).stages[0];
  assert.deepEqual([full.state, full.owed, full.paid], ["paid", 0, 6000000]);
});

test("a void stage, another currency, a zero amount or a bad token never reach the client", () => {
  const pay = clientPayments([
    stage({ seq: 1, status: "issued", due_on: "2026-12-30", invoice_no: "A-1", pay_token: "short" }),
    stage({ seq: 2, status: "void" }),
    stage({ seq: 3, currency: "EUR" }),
    stage({ seq: 4, amount_minor: 0 }),
  ], TODAY);
  assert.deepEqual(pay.stages.map((s) => s.seq), [1]);
  assert.equal(pay.stages[0].url, null, "no link without a real pay token");
});

test("documents are listed only when put there, in a fixed order, without their text", () => {
  const raw = { commissioning: { text: "Act de dare în exploatare ...", at: "2026-12-21T08:00:00Z" }, contract: { text: "CONTRACT ...", at: "2026-12-20T10:00:00Z" }, other: { text: "x" }, bad: 1 };
  assert.deepEqual(clientDocsOf(raw), [{ kind: "contract", at: "2026-12-20" }, { kind: "commissioning", at: "2026-12-21" }]);
  assert.deepEqual(clientDocsOf(null), []);
  assert.deepEqual(clientDocsOf({ contract: { text: "   " } }), []);
  assert.deepEqual(clientDocsOf([1, 2]), []);
  assert.deepEqual(clientDocText(raw, "contract"), { text: "CONTRACT ...", at: "2026-12-20" });
  assert.equal(clientDocText(raw, "other"), null);
  assert.equal(clientDocText(null, "contract"), null);
});

test("a document's text is kept as typed, minus what is not text, within a size", () => {
  assert.deepEqual(cleanClientDoc("will", "x".repeat(40)), { ok: false, error: "bad_kind" });
  assert.deepEqual(cleanClientDoc("contract", "  short  "), { ok: false, error: "empty" });
  assert.deepEqual(cleanClientDoc("contract", "x".repeat(CLIENT_DOC_MAX + 1)), { ok: false, error: "too_long" });
  const r = cleanClientDoc("contract", "\r\nPRESTATOR,\t\tBENEFICIAR,\r\nSoare SRL\u0007     Maria Rusu\r\n");
  assert.deepEqual(r, { ok: true, text: "PRESTATOR,\t\tBENEFICIAR,\nSoare SRL     Maria Rusu" });
});

test("putting a document on the page or taking it off leaves the other one alone", () => {
  const before = { commissioning: { text: "A", at: "2026-12-01T00:00:00Z", by: "u1" } };
  const put = withClientDoc(before, "contract", "B", { at: "2026-12-23T10:00:00Z", by: "u2" });
  assert.deepEqual(put, { commissioning: before.commissioning, contract: { text: "B", at: "2026-12-23T10:00:00Z", by: "u2" } });
  assert.equal(before.contract, undefined, "the stored object is not changed in place");
  assert.deepEqual(withClientDoc(put, "contract", null), { commissioning: before.commissioning });
  assert.deepEqual(withClientDoc(null, "contract", null), {});
});

test("the Word copy keeps the document line for line, its spaces included", () => {
  const text = "CONTRACT DE PRESTĂRI SERVICII\n\nPRESTATOR,          BENEFICIAR,\nSoare SRL           Maria Rusu\nA & B <c>";
  const lines = docxText(buildDocx([{ pre: text }])).split("\n");
  for (const l of text.split("\n").filter(Boolean)) assert.ok(lines.includes(l), l);
});

test("the client's page pays with the amber button, shows paid invoices outlined, and links documents by the offer's code", () => {
  const src = readFileSync(new URL("../app/p/[code]/ClientAfter.jsx", import.meta.url), "utf8");
  assert.match(src, /className="pp-btn pp-btn-accept" href=\{s\.url\}>\{ppt\("af_pay_go"/);
  assert.match(src, /className="pp-btn pp-btn-ghost" href=\{s\.url\}>\{ppt\("af_pay_see"/);
  assert.match(src, /href=\{`\/p\/\$\{code\}\/doc\/\$\{d\.kind\}`\}/);
  // every document kind has its name on the page
  for (const k of ["contract", "commissioning"]) for (const lang of ["en", "ro", "ru"]) assert.notEqual(ppt("af_doc_" + k, lang), "af_doc_" + k);
});

test("the shared document's file name never carries the offer's code", () => {
  const src = readFileSync(new URL("../app/p/[code]/doc/[kind]/word/route.js", import.meta.url), "utf8");
  const line = src.split("\n").find((l) => l.includes("const name ="));
  assert.ok(line && !/code/.test(line), line);
});
