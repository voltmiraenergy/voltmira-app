import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pdfPageCount, pullTail } from "./pdfTail.js";

const paper = (n) => Buffer.from("%PDF-1.4\n<</Type /Pages\n/Count " + n + ">>\n" + "<</Type /Page\n/Parent 1 0 R>>\n".repeat(n), "latin1");
// a paper that prints on `full` pages until it is set at `fits` of its size or smaller
const printer = (full, fits) => { const sizes = []; return { sizes, at: async (z) => { sizes.push(z); return paper(z <= fits ? full - 1 : full); } }; };

test("pages are counted from the page objects, not from the page tree", () => {
  assert.equal(pdfPageCount(paper(1)), 1);
  assert.equal(pdfPageCount(paper(3)), 3);
  assert.equal(pdfPageCount(Buffer.from("")), 0);
});

test("one page is never printed again", async () => {
  const p = printer(1, 0.95);
  assert.equal((await pullTail(paper(1), p.at)).zoom, 1);
  assert.deepEqual(p.sizes, []);
});

test("a paper with a real last page keeps its full size", async () => {
  const p = printer(2, 0.7), first = paper(2);
  const got = await pullTail(first, p.at);
  assert.equal(got.zoom, 1);
  assert.equal(got.pdf, first);
  assert.equal(p.sizes.length, 1);
});

test("a few lines too many come back onto the page before, at the largest size found that holds them", async () => {
  const p = printer(3, 0.96);
  const got = await pullTail(paper(3), p.at);
  assert.equal(pdfPageCount(got.pdf), 2);
  assert.ok(got.zoom <= 0.96 && got.zoom > 0.93, String(got.zoom));
  assert.ok(Math.min(...p.sizes) >= 0.9, "never under nine tenths of its size");
});

test("the Atelier's papers are printed this way, with room to sign above the line", () => {
  const route = readFileSync(new URL("../app/api/studio/pdf/route.js", import.meta.url), "utf8");
  assert.match(route, /pullTail: true/);
  assert.ok(Number(/\.doc-sign\{margin-top:(\d+)px/.exec(route)[1]) >= 36);
  assert.match(route, /\.pv-doc \.doc-note\{break-before:avoid\}/, "a note never starts a page without the table it explains");
});
