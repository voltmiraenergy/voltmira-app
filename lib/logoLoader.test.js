// lib/logoLoader.test.js: the loading mark is the one exact logo (lib/Logo.jsx) wherever it appears (React pages, the static Discover page,
// the offer check's script), every page links the same version of its stylesheet, and it stands still under reduced motion.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

const STROKES = [["M8 25 L14 12", "#C4543B"], ["M14.5 25 L20.5 9", "#E89B2D"], ["M21 25 L27 6.5", "#3FAE6A"]];

test("the loader draws the exact logo: the ink tile, the three strokes in their colours and the sun", () => {
  const logo = read("lib/Logo.jsx");
  for (const [d, c] of STROKES) assert.ok(logo.includes(`d="${d}" stroke="${c}"`), "lib/Logo.jsx still has " + d);
  const sources = {
    "components/LogoLoader.jsx": read("components/LogoLoader.jsx"),
    "app/_landing/page-discover.html": read("app/_landing/page-discover.html"),
    "app/_verify/dom.js": read("app/_verify/dom.js"),
  };
  for (const [f, s] of Object.entries(sources)) {
    for (const [d, c] of STROKES) {
      assert.ok(s.includes(d), `${f}: the stroke ${d}`);
      assert.ok(s.includes(c), `${f}: the colour ${c}`);
    }
    assert.ok(/20\.5/.test(s) && /2\.1/.test(s), `${f}: the sun at 20.5, 9 with radius 2.1`);
    assert.ok(s.includes("#142A21") || s.includes("LOGO_INK"), `${f}: the ink tile`);
  }
});

test("every page that shows the loader links its stylesheet, at one version", () => {
  const LOADER_CSS_HREF = /LOADER_CSS_HREF = "([^"]+)"/.exec(read("components/LogoLoader.jsx"))[1];
  assert.ok(fs.existsSync(path.join(ROOT, "public", LOADER_CSS_HREF.split("?")[0])), LOADER_CSS_HREF);
  for (const f of ["app/_landing/page-discover.html", "app/_landing/verify.html"]) {
    assert.ok(read(f).includes(`href="${LOADER_CSS_HREF}"`), `${f} links ${LOADER_CSS_HREF}`);
  }
});

test("the loader stands still under reduced motion, and a hidden loader stays hidden", () => {
  const css = read("public/vm/loader.css");
  const rm = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.ok(rm.length > 0 && /animation:none!important/.test(rm));
  assert.match(rm, /stroke-dashoffset:0/, "the strokes stand whole");
  assert.match(css, /\.vm-ld\[hidden\]\{display:none\}/);
  // a fast page never flashes the loader: the page-size one waits 0.3 s before it shows, with or without motion
  assert.match(css, /\.vm-ld-page\{[^}]*animation:vm-ld-in [^}]*\.3s both\}/);
  assert.match(rm, /\.vm-ld-page\{animation:vm-ld-in 1ms linear \.3s both\}/);
  // the brand's corner rule: nothing rounder than 8px except the fully round band
  for (const m of css.matchAll(/border-radius:\s*(\d+)px/g)) assert.ok(Number(m[1]) <= 8 || Number(m[1]) >= 50, m[0]);
});

test("the loading screens use it: the installer app, the Workshop, My VoltMira, the roof designer", () => {
  for (const f of ["app/(app)/loading.jsx", "app/(app)/studio/studio-shell.jsx", "app/my/loading.jsx", "components/SiteDesigner.jsx"]) {
    assert.match(read(f), /<LogoLoader\b/, f);
  }
  assert.match(read("app/_verify/main.js"), /loaderLine\(/, "the offer check's reading line");
  assert.ok(!/class="spin"/.test(read("app/_landing/page-discover.html")), "no rotating ring left on Discover");
});

test("Discover's busy mark hides while idle: its rule outweighs .vm-ld, which loads later", () => {
  // loader.css comes after tools.css and sets .vm-ld{display:inline-flex}; a bare .btn-busy{display:none} lost to it and showed the mark at rest
  const tools = read("public/landing/v12/tools.css");
  assert.match(tools, /\.vm-ld\.btn-busy\{display:none\}/);
  assert.match(tools, /\[aria-busy="true"\]>\.vm-ld\.btn-busy\{display:inline-flex\}/);
  assert.ok(!/(^|\n)\.btn-busy\{/.test(tools), "no single-class busy rule left to lose the cascade");
  const html = read("app/_landing/page-discover.html");
  assert.ok(html.indexOf("/landing/v12/tools.css") < html.indexOf("/vm/loader.css"), "the order the rule above is written for");
});
