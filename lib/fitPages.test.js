// The offer PDF's pages fill their sheet (lib/fitPages.js, 2026-12-06). Checked here against stand-in pages whose height grows with
// the zoom the way a real page does (narrower, so a little taller, then scaled); the real print was checked with the demo offer.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fitPagesInPage } from "./fitPages.js";

const TARGET = (264 - 6) * (96 / 25.4);

/** a stand-in page: `h` px tall at its natural width; zoom z reflows it to h * z^1.15 */
function fakePage(h, W = 680) {
  const classes = new Set(["p-page"]);
  const el = {
    style: { zoom: "", width: "" },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), has: (c) => classes.has(c) },
    getBoundingClientRect() {
      const z = Number(el.style.zoom) || 1;
      return { width: W, height: h * Math.pow(z, 1.15) };
    },
  };
  return el;
}

function run(pages, o) {
  globalThis.document = { querySelectorAll: () => pages };
  try { return fitPagesInPage(o); } finally { delete globalThis.document; }
}

test("a half-empty page is enlarged until it fills its sheet; a full page and the cover are left alone", () => {
  const half = fakePage(TARGET * 0.66), full = fakePage(TARGET * 0.98), short = fakePage(TARGET * 0.3);
  const z = run([half, full, short]);
  assert.ok(z[0] > 1.3 && z[0] <= 1.45, `the half page: ${z[0]}`);
  assert.ok(half.getBoundingClientRect().height <= TARGET, "and it still fits its sheet");
  assert.ok(TARGET - half.getBoundingClientRect().height < TARGET * 0.03, "with almost no room left");
  assert.equal(z[1], 1);
  assert.equal(full.style.zoom, "", "the full page keeps its size");
  assert.equal(z[2], 1.45, "never more than the largest enlargement");
  assert.ok(half.classList.has("fit-big") && short.classList.has("fit-big") && !full.classList.has("fit-big"), "an enlarged page is marked for its one-column lists");
});

test("a page that only just has room is left as it is, and a second run starts from scratch", () => {
  const nearly = fakePage(TARGET * 0.97);
  assert.deepEqual(run([nearly]), [1]);
  const p = fakePage(TARGET * 0.5);
  const a = run([p]), b = run([p]);
  assert.deepEqual(a, b, "the same zoom twice: the first one is undone before measuring");
});

test("a page a few lines too tall is set a little smaller, so they do not print alone; one far too tall runs on at its own size", () => {
  const over = fakePage(TARGET * 1.05), far = fakePage(TARGET * 1.6), brim = fakePage(TARGET * 1.01);
  const z = run([over, far, brim]);
  assert.ok(z[0] < 1 && z[0] >= 0.9, `the page just over: ${z[0]}`);
  assert.ok(over.getBoundingClientRect().height <= TARGET, "it fits its sheet now");
  assert.ok(!over.classList.has("fit-big"));
  assert.equal(z[1], 1, "reducing it that much would make it unreadable");
  assert.equal(far.style.zoom, "");
  assert.equal(z[2], 1, "inside the room kept free at the foot: it prints as it is");
});

test("the fit runs on the client's offer and its preview only, and the function needs nothing from outside itself", () => {
  const src = fs.readFileSync(new URL("./renderProposalPdf.js", import.meta.url), "utf8");
  assert.match(src, /if \(opts\.fit\) mark\.fit = await page\.evaluate\(fitPagesInPage, opts\.fit\)/);
  assert.match(src, /renderPdf\(`\$\{base\}\/p\/\$\{code\}\?print=1&auto=0`, \{ ready: "\.pv-top", fit: \{\}/);
  assert.match(fs.readFileSync(new URL("../app/api/projects/[id]/offer-preview-pdf/route.js", import.meta.url), "utf8"), /ready: "\.pv-top", fit: \{\}/);
  // page.evaluate sends the function's own text to the browser: a name from this module would be undefined there
  const body = fitPagesInPage.toString();
  for (const name of ["TARGET", "import", "require("]) assert.ok(!body.includes(name), name);
  const sheet = fs.readFileSync(new URL("../app/p/[code]/PrintSheet.jsx", import.meta.url), "utf8");
  assert.match(sheet, /\.p-page\.fit-big \.q-spec\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(sheet, /@page\{ size:A4; margin:17mm 15mm 16mm;/, "the sheet's margins are the ones the fit counts on (297 - 17 - 16 = 264 mm)");
});
