// The PDFs are set in the static Inter the renderer injects (lib/interEmbed.js): the site's own font files are variable fonts, which
// Chromium prints as faint Type3 bitmaps, so the renderer must drop them as it drops Google's.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("the PDF renderer drops every variable font the pages load", () => {
  const src = fs.readFileSync(new URL("./renderProposalPdf.js", import.meta.url), "utf8");
  for (const u of ["fonts.googleapis.com", "fonts.gstatic.com", "/app/fonts.css", "/landing/v8/fonts/"]) assert.ok(src.includes(`url.includes("${u}")`), u);
  const layout = fs.readFileSync(new URL("../app/layout.jsx", import.meta.url), "utf8");
  assert.match(layout, /href="\/app\/fonts\.css/, "the pages load the site's fonts from /app/fonts.css");
  assert.ok(!/fonts\.googleapis\.com/.test(layout), "and no longer from Google");
});
