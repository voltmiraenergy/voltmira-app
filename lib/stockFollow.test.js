import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bomNeeds, installedOn, stockChange, stockPicture, stockAlerts, holdsStock, catalogOn, productName, onHandOf, LOW_STOCK } from "./stockFollow.js";

const U = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const PANEL = U(1), INV = U(2), BATT = U(3), OFF = U(4);

const products = [
  { id: PANEL, brand: "JA Solar", model: "JAM54D40 440W", stock: 30, track_stock: true },
  { id: INV, brand: "Huawei", model: "SUN2000-10KTL-M1", stock: 2, track_stock: true },
  { id: BATT, brand: "Pylontech", model: "US5000", stock: 0, track_stock: true },
  { id: OFF, brand: "Generic", model: "AC/DC kit", stock: 0, track_stock: false },
];
const job = (id, o) => ({ id, status: "won", market: "MD", updated_at: "2026-12-01T10:00:00Z", install_progress: {}, bom: [], ...o });

test("a bill of materials counts whole units per catalog product, and skips what is not one", () => {
  const m = bomNeeds([
    { productId: PANEL, qty: 12 }, { productId: PANEL, qty: 2 },
    { productId: INV, qty: 0.5 },                 // a part unit is a whole one
    { productId: BATT, qty: 0 }, { productId: BATT, qty: -3 }, { productId: BATT, qty: "x" },
    { kind: "labour", qty: 1 },                   // no catalog product
    { productId: "not-a-uuid", qty: 4 },
    null,
  ]);
  assert.deepEqual([...m], [[PANEL, 14], [INV, 1]]);
  assert.equal(bomNeeds(null).size, 0);
  assert.equal(bomNeeds("nope").size, 0);
  // 2.0000000001 from float sums is still 2
  assert.equal(bomNeeds([{ productId: PANEL, qty: 0.1 + 0.2 }, { productId: PANEL, qty: 1.7 }]).get(PANEL), 2);
});

test("installed means what every screen means: the tick, or the grid file's installed, meter or contract stage", () => {
  assert.equal(installedOn({ install_progress: { install: "2026-12-20" } }), "2026-12-20");
  assert.equal(installedOn({ install_progress: {} }), null);
  assert.equal(installedOn({ market: "MD", install_progress: { gridFile: { stages: { meter: "2026-12-21" } } } }), "2026-12-21");
  assert.equal(installedOn({ market: "MD", install_progress: { gridFile: { stages: { applied: "2026-12-01" } } } }), null);
  assert.equal(installedOn({ market: "UA", install_progress: { gridFile: { stages: { ua_installed: "2026-12-22" } } } }), "2026-12-22");
  assert.equal(installedOn(null), null);
});

test("only the change moves stock: taken when installed, returned when taken back, else nothing", () => {
  const none = { install_progress: {} };
  const inst = { install_progress: { install: "2026-12-23" } };
  assert.equal(stockChange(none, inst), "take");
  assert.equal(stockChange(inst, none), "return");
  assert.equal(stockChange(inst, { install_progress: { install: "2026-12-23", grid: "2026-12-24" } }), null);
  assert.equal(stockChange(none, { install_progress: { deposit: "2026-12-23" } }), null);
  // the operator's meter on a Moldovan file installs the job
  assert.equal(stockChange({ market: "MD", install_progress: {} }, { market: "MD", install_progress: { gridFile: { stages: { meter: "2026-12-23" } } } }), "take");
});

test("signed jobs hold their units until installed; the first signed is served first", () => {
  const pic = stockPicture({
    products,
    projects: [
      job("a", { bom: [{ productId: PANEL, qty: 20 }, { productId: INV, qty: 1 }] }),
      job("b", { bom: [{ productId: PANEL, qty: 14 }, { productId: INV, qty: 1 }, { productId: BATT, qty: 1 }] }),
      job("c", { bom: [{ productId: PANEL, qty: 50 }], install_progress: { install: "2026-11-02" } }),   // installed: holds nothing
      job("d", { status: "lost", bom: [{ productId: PANEL, qty: 50 }] }),
      job("e", { status: "sent", bom: [{ productId: INV, qty: 2 }] }),                                     // out with a client
      job("f", { bom: [{ productId: OFF, qty: 9 }] }),                                                     // untracked only
    ],
    signedAt: new Map([["a", "2026-12-02T09:00:00Z"], ["b", "2026-12-05T09:00:00Z"]]),
  });
  const by = Object.fromEntries(pic.items.map((i) => [i.id, i]));
  assert.deepEqual(Object.keys(by).sort(), [PANEL, INV, BATT].sort(), "untracked products are not in the picture");
  assert.deepEqual([by[PANEL].onHand, by[PANEL].reserved, by[PANEL].free, by[PANEL].tier], [30, 34, -4, "out"]);
  assert.deepEqual([by[INV].onHand, by[INV].reserved, by[INV].free, by[INV].tier, by[INV].sent], [2, 2, 0, "out", 2]);
  assert.deepEqual([by[BATT].reserved, by[BATT].free], [1, -1]);
  // "a" signed first gets its 20 panels; "b" is short of 14 with 10 left, and short of the battery
  assert.deepEqual(pic.short.map((s) => [s.projectId, s.productId, s.need, s.have]).sort(), [["b", BATT, 1, 0], ["b", PANEL, 14, 10]].sort());
  assert.equal(pic.short.find((s) => s.productId === PANEL).name, "JA Solar JAM54D40 440W");
});

test("without signing dates the jobs are served in the order they last changed", () => {
  const pic = stockPicture({
    products: [{ id: INV, brand: "Huawei", model: "X", stock: 1, track_stock: true }],
    projects: [job("late", { updated_at: "2026-12-10T00:00:00Z", bom: [{ productId: INV, qty: 1 }] }),
      job("early", { updated_at: "2026-12-01T00:00:00Z", bom: [{ productId: INV, qty: 1 }] })],
  });
  assert.deepEqual(pic.short.map((s) => s.projectId), ["late"]);
});

test("a free count above the low mark is fine; at or under it is low", () => {
  const mk = (stock) => stockPicture({ products: [{ id: PANEL, stock, track_stock: true }], projects: [] }).items[0].tier;
  assert.equal(mk(LOW_STOCK + 1), "ok");
  assert.equal(mk(LOW_STOCK), "low");
  assert.equal(mk(1), "low");
  assert.equal(mk(0), "out");
});

test("the dashboard is told only about products someone is selling, most urgent first", () => {
  const pic = { items: [
    { id: "1", name: "B", tier: "low", free: 2, reserved: 3, sent: 0 },
    { id: "2", name: "A", tier: "out", free: -4, reserved: 10, sent: 0 },
    { id: "3", name: "C", tier: "out", free: 0, reserved: 0, sent: 0 },   // nobody is selling it: quiet
    { id: "4", name: "D", tier: "ok", free: 40, reserved: 5, sent: 0 },
    { id: "5", name: "E", tier: "out", free: 0, reserved: 0, sent: 3 },   // on an offer out with a client
  ] };
  assert.deepEqual(stockAlerts(pic).map((i) => i.id), ["2", "5", "1"]);
  assert.deepEqual(stockAlerts(pic, 1).map((i) => i.id), ["2"]);
  assert.deepEqual(stockAlerts(null), []);
});

test("the helpers", () => {
  assert.equal(holdsStock(job("x")), true);
  assert.equal(holdsStock(job("x", { status: "sent" })), false);
  assert.equal(holdsStock(job("x", { install_progress: { install: "2026-12-01" } })), false);
  assert.equal(productName({ brand: "JA Solar", model: "" }), "JA Solar");
  assert.equal(onHandOf({ stock: -3 }), 0);
  assert.equal(onHandOf({ stock: "7" }), 7);
  assert.equal(catalogOn({ CATALOG_PAGE: "on" }), true);
  assert.equal(catalogOn({ CATALOG_PAGE: "ON" }), true);
  assert.equal(catalogOn({ CATALOG_PAGE: "off" }), false);
  assert.equal(catalogOn({ CATALOG_PAGE: " OFF " }), false);
  assert.equal(catalogOn({}), true, "on by default since 2026-12-23");
  assert.equal(catalogOn({ CATALOG_PAGE: "" }), true);
});

test("the low mark is the catalog's own", () => {
  const src = readFileSync(new URL("../app/(app)/catalog/CatalogManager.jsx", import.meta.url), "utf8");
  const m = src.match(/const LOW_STOCK = (\d+);/);
  assert.ok(m, "CatalogManager.jsx declares LOW_STOCK");
  assert.equal(Number(m[1]), LOW_STOCK);
});
