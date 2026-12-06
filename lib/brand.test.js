// The installers' product is "VoltMira Studio" (lib/brand.js; Batch 6 named it "VoltMira Montaj", Batch 7 renamed it the same day,
// 2026-12-05). These checks hold the name where an installer or their client meets it, keep it off the homeowners' side (My VoltMira),
// keep the logo itself untouched, and keep the app's own tools hub ("Atelier") from sharing the product's name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRAND, PRO_NAME, PRO_BRAND, proTitle } from "./brand.js";
import { t } from "./i18n.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const LANGS = ["en", "ro", "ru", "uk"];
const appFiles = (dir) => readdirSync(join(ROOT, ...dir.split("/")), { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && /\.(jsx?|mjs|html)$/.test(d.name) && !/\.test\./.test(d.name))
  .map((d) => join(d.parentPath ?? d.path, d.name));

test("one name, built from the brand", () => {
  assert.equal(BRAND, "VoltMira");
  assert.equal(PRO_NAME, "Studio");
  assert.equal(PRO_BRAND, "VoltMira Studio");
  assert.equal(proTitle("Quotes"), "Quotes | VoltMira Studio");
});

test("every tab title in the installer app names VoltMira Studio", () => {
  const bare = [];
  for (const f of appFiles("app/(app)")) {
    readFileSync(f, "utf8").split(/\r?\n/).forEach((line, i) => {
      if (/\| VoltMira(?! Studio)["'`]/.test(line)) bare.push(`${f.slice(ROOT.length)}:${i + 1}`);
    });
  }
  assert.deepEqual(bare, []);
  assert.match(read("lib/pageTitle.js"), /proTitle\(text\)/);
});

test("the old name is gone: no page, text or e-mail still says VoltMira Montaj", () => {
  const left = [];
  for (const dir of ["app", "lib", "components"]) for (const f of appFiles(dir)) {
    if (f.endsWith("brand.test.js")) continue;
    if (/VoltMira Montaj/.test(readFileSync(f, "utf8"))) left.push(f.slice(ROOT.length));
  }
  assert.deepEqual(left, []);
});

test("the name sits beside the logo, and the logo itself is unchanged", () => {
  const layout = read("app/(app)/layout.jsx");
  assert.match(layout, /<Logo size=\{32\} \/><span className="logo-sub" aria-hidden="true">\{PRO_NAME\}<\/span>/);
  assert.match(layout, /aria-label=\{PRO_BRAND\}/);
  assert.match(read("app/login/LoginForm.jsx"), /<span><b>Volt<\/b><i>Mira<\/i><\/span>\s*<span className="fp-sub">Studio<\/span>/);
  assert.ok(!/Studio|Montaj/.test(read("lib/Logo.jsx")), "the logo draws only VoltMira");
});

test("the app's tools hub is the Atelier, so it never shares the product's name", () => {
  assert.deepEqual([t("nav_studio", "en"), t("nav_studio", "ro"), t("nav_studio", "ru"), t("nav_studio", "uk")],
    ["Workshop", "Atelier", "Мастерская", "Майстерня"]);
  for (const l of LANGS) for (const k of ["sj_h", "sj_open"]) assert.ok(!/Studio/.test(t(k, l)), `${l}: ${k}`);
});

test("a client's offer says it was made with the installer's tool, in every language", () => {
  for (const l of LANGS) {
    assert.match(t("powered_by", l), /VoltMira Studio/, `${l}: the offer credit`);
    assert.match(t("wg_powered", l), /VoltMira Studio/, `${l}: the lead widget`);
  }
  const text = read("app/p/[code]/text.js");
  const made = /pv_made: \{([^}]*)\}/.exec(text)[1];
  assert.equal((made.match(/VoltMira Studio/g) || []).length, 4, "the PDF footer, in four languages");
});

test("the homeowners' side keeps its own name: My VoltMira's sign-in and texts never name the installers' product", () => {
  for (const f of ["lib/my/copy.js", "app/my/login/page.jsx"]) assert.ok(!/VoltMira Studio|Montaj/.test(read(f)), f);
});
