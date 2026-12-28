// The editor's autosave says "Saved" only when the quote really is saved (lib/projectSave.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { saveProjectRow, missingColumn, OPTIONAL_COLUMNS, NO_ROW } from "./projectSave.js";

/** A fake table: refuses the columns it lacks the way PostgREST does, or fails with `fail` on any write. */
function table({ lacks = [], fail = null, pg = false } = {}) {
  const writes = [];
  const update = async (row) => {
    writes.push({ ...row });
    if (fail) return { error: fail };
    const missing = Object.keys(row).find((k) => lacks.includes(k));
    if (missing) return { error: { message: pg ? `column "${missing}" of relation "projects" does not exist` : `Could not find the '${missing}' column of 'projects' in the schema cache` } };
    return { error: null };
  };
  return { update, writes };
}
const ROW = { title: "Casa", kw: 6.6, price: 98500, bom: [{ sku: "p1" }], options: {}, site_design: { planes: [] }, lat: 47, lon: 28.8, client_email: "", tariff_mode: "flat", offer_currency: "MDL" };

test("everything goes in one write when the database has every column", async () => {
  const t = table();
  const r = await saveProjectRow(t.update, ROW);
  assert.equal(r.error, null);
  assert.deepEqual(r.dropped, []);
  assert.equal(t.writes.length, 1);
  assert.deepEqual(t.writes[0], ROW, "the BOM, the roof design and the rest are in the same write as the price");
});

test("a column a migration has not added yet is left out, and only that column", async () => {
  for (const pg of [false, true]) {
    const t = table({ lacks: ["site_design", "offer_currency"], pg });
    const r = await saveProjectRow(t.update, ROW);
    assert.equal(r.error, null, "the rest is saved");
    assert.deepEqual(r.dropped.sort(), ["offer_currency", "site_design"]);
    const last = t.writes.at(-1);
    assert.ok(!("site_design" in last) && !("offer_currency" in last));
    assert.deepEqual(last.bom, ROW.bom, "the BOM is still written");
  }
});

test("a column already known to be missing is not sent again (no extra request on every save)", async () => {
  const t = table({ lacks: ["site_design"] });
  const r = await saveProjectRow(t.update, ROW, { skip: new Set(["site_design"]) });
  assert.equal(r.error, null);
  assert.equal(t.writes.length, 1);
  assert.deepEqual(r.dropped, ["site_design"]);
});

test("any other failure is a failure: never reported as saved", async () => {
  for (const fail of [{ message: "new row violates row-level security policy" }, { message: "JWT expired" }, { message: "Failed to fetch" }]) {
    const t = table({ fail });
    const r = await saveProjectRow(t.update, ROW);
    assert.equal(r.error, fail);
    assert.equal(t.writes.length, 1);
  }
  // a required column missing is not dropped quietly
  const t = table({ lacks: ["price"] });
  const r = await saveProjectRow(t.update, ROW);
  assert.ok(r.error, "a missing required column fails the save");
});

test("the missing-column reading", () => {
  assert.equal(missingColumn({ message: "Could not find the 'bom' column of 'projects' in the schema cache" }), "bom");
  assert.equal(missingColumn({ message: 'column "ua_plan" of relation "projects" does not exist' }), "ua_plan");
  assert.equal(missingColumn({ message: "permission denied for table projects" }), null);
  assert.equal(missingColumn(null), null);
  assert.ok(OPTIONAL_COLUMNS.includes("bom") && !OPTIONAL_COLUMNS.includes("price"));
});

test("a save that changed no row is a failure (the sign-in ended, or the quote is gone)", async () => {
  const r = await saveProjectRow(async () => ({ error: null, data: [] }), ROW);
  assert.equal(r.error?.message, NO_ROW);
  const ok = await saveProjectRow(async () => ({ error: null, data: [{ id: "1", updated_at: "x" }] }), ROW);
  assert.equal(ok.error, null);
  assert.equal(ok.rows[0].updated_at, "x");
});
