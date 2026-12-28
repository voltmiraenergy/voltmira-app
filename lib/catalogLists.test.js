// lib/catalogLists.test.js: what an installer picks equipment from (the catalog's browser, the parts picker on a quote, the Atelier's
// Equipment step). In December 2026 the three offered a battery nobody makes, the quote's picker stated example distributors' stock as
// fact, and the cards spoke English with decimal points in Romanian ("6 kW, hybrid", "Voc 39.6 V", "14z termen").
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as catalog from "./supplierCatalog.js";
import { ALL_SUPPLIER_PRODUCTS, LISTED_PRODUCTS, findSupplierProduct, findWarrantyInfo } from "./supplierCatalog.js";
import { formatRowValue, compareRows } from "./catalogCompare.js";
import { t } from "./i18n.js";

const src = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const require = createRequire(import.meta.url);
const built = require("esbuild").buildSync({
  entryPoints: [fileURLToPath(new URL("../app/(app)/catalog/ProductCard.jsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic", external: ["react", "react/jsx-runtime"], logLevel: "error",
});
const mod = { exports: {} };
new Function("require", "module", "exports", built.outputFiles[0].text)(require, mod, mod.exports);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const nothing = () => {};
const card = (p, lang) => renderToStaticMarkup(createElement(mod.exports.default, {
  p, lang, isAdded: false, addPending: false, onAdd: nothing, onOpenDetail: nothing,
  compareEnabled: false, isCompared: false, compareFull: false, onToggleCompare: nothing,
}));
const part = (html, cls) => new RegExp(`<span class="${cls}">([^<]*)<`).exec(html)?.[1] ?? null;

test("the stand-in battery is in no list, and a quote that already names it still finds its figures", () => {
  const made = ALL_SUPPLIER_PRODUCTS.filter((p) => p.placeholder);
  assert.deepEqual(made.map((p) => p.id), ["generic-nmc-5000"]);
  assert.ok(!LISTED_PRODUCTS.some((p) => p.placeholder));
  assert.equal(LISTED_PRODUCTS.length, ALL_SUPPLIER_PRODUCTS.length - 1);
  assert.equal(findSupplierProduct(made[0].brand, made[0].model)?.id, made[0].id);
  assert.equal(findWarrantyInfo(made[0].brand, made[0].model), null, "nobody stands behind its warranty years");
  for (const f of ["components/BomCard.jsx", "app/(app)/catalog/SupplierCatalogBrowser.jsx"]) {
    assert.doesNotMatch(src(f), /\bALL_SUPPLIER_PRODUCTS\b/, f + " offers only what a maker sells");
  }
  assert.match(src("app/(app)/studio/jobs/[id]/configure/EquipmentStep.jsx"), /items=\{BATTERIES\.filter\(\(b\) => !b\.placeholder/);
});

test("the parts picker on a quote names no example distributor and no example stock, and says what its prices are", () => {
  const s = src("components/BomCard.jsx");
  assert.doesNotMatch(s, /findSupplier\(|supplierId|leadDays/);
  assert.match(s, /Prețurile de aici sunt orientative/);
});

// Two made-up distributors ("NordSun Distribution", "EuroVolt Trading") sold every product until 2026-12-25, with invented stock and
// lead times. No distributor is connected, so nothing may say who sells a product, how many there are or when they arrive.
test("the equipment list names makers only: no distributor, no stock, no lead time, and says its prices are indicative", () => {
  assert.equal(catalog.SUPPLIERS, undefined);
  assert.equal(catalog.findSupplier, undefined);
  for (const p of ALL_SUPPLIER_PRODUCTS) for (const k of ["supplierId", "stock", "leadDays"]) assert.ok(!(k in p), `${p.id} has ${k}`);
  for (const f of ["lib/supplierCatalog.js", "lib/i18n.js", "app/(app)/catalog/SupplierCatalogBrowser.jsx", "app/(app)/catalog/ProductCard.jsx",
    "app/(app)/catalog/ProductDetailModal.jsx", "app/(app)/studio/jobs/[id]/configure/InstallationStep.jsx"]) {
    assert.doesNotMatch(src(f), /nordsun|eurovolt|supplierId|leadDays/i, f);
  }
  for (const lang of ["ro", "en", "ru"]) {
    assert.match(t("cat_sup_note", lang), { ro: /orientative/, en: /indicative/, ru: /ориентировочные/ }[lang]);
    assert.doesNotMatch(t("cat_sup_title", lang) + t("cat_sup_browse", lang), /furnizor|supplier|distribu|поставщик|дистрибьютор/i, lang);
    assert.doesNotMatch(t("cat_sup_sub", lang), /reale|cu datele producătorului|\breal\b|own data|реальные|с данными производителя/i);
  }
});

test("every product card speaks the reader's language, decimals and plurals", () => {
  for (const lang of ["ro", "ru"]) for (const p of LISTED_PRODUCTS) {
    const html = card(p, lang), spec = part(html, "cat-spec");
    assert.ok(spec, p.id);
    assert.doesNotMatch(spec, /\d\.\d{1,2}(?!\d)/, `${lang} ${p.id}: a decimal point in "${spec}"`);
    assert.doesNotMatch(spec, /\b(hybrid|string|roof|tile|hooks?|sheet|ground|mount|flat|ballasted|cycles)\b/i, `${lang} ${p.id}: English in "${spec}"`);
    assert.doesNotMatch(html, /[{}]/, p.id);
  }
  const by = (id) => LISTED_PRODUCTS.find((p) => p.id === id);
  assert.equal(part(card(by("pylontech-us5000x2"), "ro"), "cat-spec"), "9,6 kWh, LiFePO₄, 6.000 de cicluri");
  assert.equal(part(card(by("pylontech-us5000x2"), "en"), "cat-spec"), "9.6 kWh, LiFePO₄, 6,000 cycles");
  assert.equal(part(card(by("k2-dome6"), "ro"), "cat-spec"), "acoperiș plat, cu balast");
});

test("the product's window writes cycles and prices as the card does", () => {
  const p = LISTED_PRODUCTS.find((x) => x.kind === "battery" && x.cycles === 6000), row = (lang) => compareRows("battery", lang).find((r) => r.key === "cycles");
  assert.equal(formatRowValue(row("ro"), p, "ro"), "6.000");
  assert.equal(formatRowValue(row("en"), p, "en"), "6,000");
  const m = LISTED_PRODUCTS.find((x) => x.kind === "mounting" && x.eurPerKw === 60);
  assert.equal(formatRowValue(compareRows("mounting", "ro").find((r) => r.key === "eurPerKw"), m, "ro"), "€60");
});

// Parked under the screen's edge and nothing more, the empty bar showed through a phone browser's glass toolbar as a dark block.
test("a message bar waiting under the screen is see-through until it has a message", () => {
  let seen = 0;
  for (const f of ["app/login/page.jsx", "app/(app)/AppTheme.jsx", "app/(app)/studio/studio-kit.jsx"]) {
    const css = src(f).replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of css.matchAll(/(\.(?:pv-)?toast)\{([^}]*position:fixed[^}]*)\}/g)) {
      seen++;
      assert.match(m[2], /opacity:0/, `${f} ${m[1]}`);
      assert.match(css, new RegExp(m[1].replace(".", "\\.") + "\\.show\\{[^}]*opacity:1"), `${f} ${m[1]}.show`);
    }
  }
  assert.equal(seen, 3);
});

test("the phone's \"More\" menu is hidden while it is closed, so its links take no focus", () => {
  const css = src("app/(app)/AppTheme.jsx").replace(/\/\*[\s\S]*?\*\//g, "");
  const closed = /\.more-sheet\{([^}]*translateY\(110%\)[^}]*)\}/.exec(css)[1];
  assert.match(closed, /visibility:hidden/);
  assert.match(/\.more-sheet\.open\{([^}]*)\}/.exec(css)[1], /visibility:visible/);
});
