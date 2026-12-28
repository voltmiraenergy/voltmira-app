import { test } from "node:test";
import assert from "node:assert/strict";
import { followStock } from "./stockServer.js";

const U = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const JOB = U(100), CO = U(200), OTHER_CO = U(201);
const PANEL = U(1), INV = U(2), KIT = U(3), FOREIGN = U(4);
const ON = { CATALOG_PAGE: "on" };
const NONE = { install_progress: {} };
const INSTALLED = { install_progress: { install: "2026-12-23" } };

/** A small in-memory stand-in for the Supabase client: the calls lib/stockServer.js makes, nothing more. */
function fakeDb({ withMoves = true, before = null } = {}) {
  const tables = {
    projects: [{ id: JOB, company_id: CO, market: "MD", status: "won", install_progress: {},
      bom: [{ productId: PANEL, qty: 12 }, { productId: INV, qty: 2 }, { productId: KIT, qty: 1 }, { productId: FOREIGN, qty: 1 }, { kind: "labour", qty: 1 }] }],
    products: [
      { id: PANEL, company_id: CO, stock: 20, track_stock: true },
      { id: INV, company_id: CO, stock: 1, track_stock: true },        // fewer than the job needs
      { id: KIT, company_id: CO, stock: 9, track_stock: false },       // not tracked
      { id: FOREIGN, company_id: OTHER_CO, stock: 50, track_stock: true },
    ],
    audit_log: [],
  };
  if (withMoves) tables.stock_moves = [];
  const log = [];
  let n = 0;
  const run = (st) => {
    log.push(st);
    if (before) { const r = before(st, tables); if (r) return r; }
    const t = tables[st.table];
    if (!t) return { data: null, error: { code: "42P01", message: `relation "public.${st.table}" does not exist` } };
    const hit = (r) => st.filters.every((f) => f(r));
    if (st.op === "select") {
      const rows = t.filter(hit).map((r) => ({ ...r }));
      return { data: st.single ? rows[0] ?? null : rows, error: null };
    }
    if (st.op === "insert") {
      const row = { id: "m" + ++n, ...st.row };
      if (st.table === "stock_moves" && t.some((r) => r.project_id === row.project_id && r.product_id === row.product_id && r.kind === row.kind))
        return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
      t.push(row);
      return { data: st.single ? { id: row.id } : null, error: null };
    }
    if (st.op === "update") {
      const rows = t.filter(hit);
      for (const r of rows) Object.assign(r, st.patch);
      return { data: st.rows ? rows.map((r) => ({ id: r.id })) : null, error: null };
    }
    if (st.op === "delete") {
      const rows = t.filter(hit);
      tables[st.table] = t.filter((r) => !hit(r));
      return { data: st.rows ? rows.map((r) => ({ ...r })) : null, error: null };
    }
    throw new Error("unexpected " + st.op);
  };
  const from = (table) => {
    const st = { table, op: "select", filters: [], rows: false, single: false };
    const b = {
      select() { if (st.op !== "select") st.rows = true; return b; },
      insert(row) { st.op = "insert"; st.row = row; return b; },
      update(patch) { st.op = "update"; st.patch = patch; return b; },
      delete() { st.op = "delete"; return b; },
      eq(k, v) { st.filters.push((r) => r[k] === v); return b; },
      in(k, vs) { st.filters.push((r) => vs.includes(r[k])); return b; },
      maybeSingle() { st.single = true; return b; },
      single() { st.single = true; return b; },
      then(ok, bad) { return Promise.resolve().then(() => run(st)).then(ok, bad); },
    };
    return b;
  };
  return { from, tables, log };
}
const stockOf = (db, id) => db.tables.products.find((p) => p.id === id).stock;

test("installing a job takes its tracked units from the count, never below zero, and records what left", async () => {
  const db = fakeDb();
  const r = await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, actor: { id: "u1", email: "crew@example.test" }, env: ON });
  assert.equal(r.ok, true);
  assert.equal(r.change, "take");
  assert.equal(stockOf(db, PANEL), 8);
  assert.equal(stockOf(db, INV), 0, "it had 1 and the job needs 2: what was there left, no more");
  assert.equal(stockOf(db, KIT), 9, "an untracked product is a price-list entry: never counted");
  assert.equal(stockOf(db, FOREIGN), 50, "another workspace's product is never touched");
  const moves = db.tables.stock_moves.map((m) => [m.product_id, m.qty, m.need, m.kind, m.company_id]).sort();
  assert.deepEqual(moves, [[INV, 1, 2, "install", CO], [PANEL, 12, 12, "install", CO]].sort());
  assert.equal(db.tables.audit_log.length, 1);
  assert.equal(db.tables.audit_log[0].action, "stock.install_take");
  assert.equal(db.tables.audit_log[0].entity_id, JOB);
});

test("a second take of the same installation takes nothing (a double tap, or a phone sending its queue late)", async () => {
  const db = fakeDb();
  await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  const again = await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  assert.equal(again.ok, true);
  assert.deepEqual(again.lines, []);
  assert.equal(stockOf(db, PANEL), 8);
  assert.equal(db.tables.stock_moves.length, 2);
  assert.equal(db.tables.audit_log.length, 1, "nothing moved, nothing audited");
});

test("taking the installation back returns exactly what was taken", async () => {
  const db = fakeDb();
  await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  const r = await followStock(db, { projectId: JOB, before: INSTALLED, after: NONE, env: ON });
  assert.equal(r.ok, true);
  assert.equal(r.change, "return");
  assert.equal(stockOf(db, PANEL), 20);
  assert.equal(stockOf(db, INV), 1, "1 left the shelf, so 1 comes back, not the 2 the job needed");
  assert.equal(db.tables.stock_moves.length, 0);
  assert.equal(db.tables.audit_log.at(-1).action, "stock.install_return");
  // and a second untick returns nothing more
  const again = await followStock(db, { projectId: JOB, before: INSTALLED, after: NONE, env: ON });
  assert.deepEqual(again.lines, []);
  assert.equal(stockOf(db, PANEL), 20);
});

test("a teammate changing the count at the same moment is not overwritten", async () => {
  let bumped = false;
  const db = fakeDb({
    before: (st, tables) => {
      // between our read and our write, someone types 25 for the panels in the catalog
      if (!bumped && st.table === "products" && st.op === "update") { bumped = true; tables.products.find((p) => p.id === PANEL).stock = 25; }
      return null;
    },
  });
  await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  assert.equal(stockOf(db, PANEL), 13, "25 typed by the teammate, minus the job's 12");
});

test("before add-stock-moves.sql nothing is taken, and the tick is not blocked", async () => {
  const db = fakeDb({ withMoves: false });
  const r = await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  assert.equal(r.ok, false);
  assert.equal(r.needsDb, true);
  assert.equal(stockOf(db, PANEL), 20);
  assert.equal(stockOf(db, INV), 1);
  const back = await followStock(db, { projectId: JOB, before: INSTALLED, after: NONE, env: ON });
  assert.equal(back.needsDb, true);
});

test("with the catalog off nothing is taken, but what was taken can still come back", async () => {
  const db = fakeDb();
  const off = await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: { CATALOG_PAGE: "off" } });
  assert.equal(off.change, null);
  assert.equal(db.log.length, 0, "not even a read");
  await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  await followStock(db, { projectId: JOB, before: INSTALLED, after: NONE, env: { CATALOG_PAGE: "off" } });
  assert.equal(stockOf(db, PANEL), 20);
});

test("only the change moves stock: another step on an installed job, or a Moldovan meter, are read right", async () => {
  const db = fakeDb();
  const r = await followStock(db, { projectId: JOB, before: INSTALLED, after: { install_progress: { install: "2026-12-23", grid: "2026-12-24" } }, env: ON });
  assert.equal(r.change, null);
  assert.equal(db.log.length, 0);
  const meter = await followStock(db, { projectId: JOB, before: { market: "MD", install_progress: {} },
    after: { market: "MD", install_progress: { gridFile: { stages: { meter: "2026-12-23" } } } }, env: ON });
  assert.equal(meter.change, "take");
  assert.equal(stockOf(db, PANEL), 8);
});

test("a failed count lets the lock go, so the next tick can try again; nothing ever throws", async () => {
  let fail = true;
  const db = fakeDb({ before: (st) => (fail && st.table === "products" && st.op === "update" ? { data: null, error: { message: "timeout" } } : null) });
  const r = await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  assert.equal(r.ok, false);
  assert.equal(r.error, "count");
  assert.equal(db.tables.stock_moves.length, 0, "no row claims units that never left");
  fail = false;
  const retry = await followStock(db, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  assert.equal(retry.ok, true);
  assert.equal(stockOf(db, PANEL), 8);

  const broken = { from() { throw new Error("db down"); } };
  const quiet = await followStock(broken, { projectId: JOB, before: NONE, after: INSTALLED, env: ON });
  assert.equal(quiet.ok, false);
  const bad = await followStock(db, { projectId: "../x", before: NONE, after: INSTALLED, env: ON });
  assert.equal(bad.error, "bad_id");
});
