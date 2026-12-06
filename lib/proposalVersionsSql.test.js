// supabase/add-proposal-versions.sql run by a REAL Postgres (PGlite, in-process), on top of the installer schema
// (supabase/schema.sql, then add-quote-fast.sql, which set the event kinds this file widens). Row level security is
// exercised as PostgREST does it: the `authenticated` role with the person's JWT subject.
// Simulated, and so NOT proven here: Supabase itself (Auth, PostgREST, the real project's settings and every migration
// run on it since schema.sql). It proves the file runs, runs again safely, numbers the existing offers right, and that a
// workspace reads and adds only its own versions and can never change or remove one.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { SUPABASE_BOOTSTRAP, addUser, asUser, tryAsUser, asAdmin } from "./my/testing/pgliteDb.js";

const sql = (f) => fs.readFileSync(new URL(`../supabase/${f}`, import.meta.url), "utf8");
// schema.sql's pvgis policy calls auth.role(), which the consumer bootstrap does not need
const AUTH_ROLE = `create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', 'anon') $$;
grant execute on function auth.role() to anon, authenticated, service_role;`;

async function installerDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_BOOTSTRAP);
  await db.exec(AUTH_ROLE);
  await db.exec(sql("schema.sql"));
  await db.exec(sql("add-quote-fast.sql"));
  return db;
}

async function seed(db) {
  const ids = {};
  for (const w of ["a", "b"]) {
    const co = (await db.query("insert into companies (name) values ($1) returning id", [`Firma ${w}`])).rows[0].id;
    const uid = await addUser(db, `${w}@example.test`);
    await db.query("insert into profiles (id, company_id, role) values ($1, $2, 'owner')", [uid, co]);
    const pj = (await db.query("insert into projects (company_id, title) values ($1, 'Casa') returning id", [co])).rows[0].id;
    ids[w] = { co, uid, pj };
  }
  const offer = (code, w, snapshot, accepted = false) => db.query(
    "insert into proposals (code, project_id, company_id, snapshot, accepted_at) values ($1, $2, $3, $4, $5)",
    [code, ids[w].pj, ids[w].co, JSON.stringify(snapshot), accepted ? new Date("2026-11-20T10:00:00Z") : null]);
  await offer("aold0001", "a", { kw: 6.16, price: 3.62 }, true);  // made before versions, already signed
  await offer("aupd0002", "a", { kw: 8.8, version: 2 });           // updated while the table did not exist: the client sees -v2
  await offer("abad0003", "a", { kw: 5, version: "x" });           // a version that is not a number counts as 1
  await offer("bold0001", "b", { kw: 10 });
  return ids;
}

test("the file runs on the installer schema, and a second run changes nothing", async () => {
  const db = await installerDb();
  await seed(db);
  await db.exec(sql("add-proposal-versions.sql"));
  const once = (await db.query("select code, version from proposal_versions order by code")).rows;
  await db.exec(sql("add-proposal-versions.sql"));
  const twice = (await db.query("select code, version from proposal_versions order by code")).rows;
  assert.deepEqual(twice, once, "run again: no second copy of any version");
  assert.deepEqual(once.map((r) => [r.code, r.version]), [["abad0003", 1], ["aold0001", 1], ["aupd0002", 2], ["bold0001", 1]],
    "each existing offer is recorded as the version its client sees now");
  // the signed offer's record is exactly what was signed
  const signed = (await db.query("select v.snapshot = p.snapshot as same from proposal_versions v join proposals p using (code) where code = 'aold0001'")).rows[0];
  assert.equal(signed.same, true);
  await db.close();
});

test("a workspace reads and adds only its own versions, and can never change or remove one", async () => {
  const db = await installerDb();
  const ids = await seed(db);
  await db.exec(sql("add-proposal-versions.sql"));
  const { a, b } = ids;

  const seen = await asUser(db, a.uid, async (tx) => (await tx.query("select code from proposal_versions order by code")).rows.map((r) => r.code));
  assert.deepEqual(seen, ["abad0003", "aold0001", "aupd0002"], "workspace b's offer is not visible to a");
  assert.deepEqual(await asUser(db, null, async (tx) => (await tx.query("select code from proposal_versions")).rows), [], "signed out: nothing");

  // a new version of its own offer: allowed
  const add = await tryAsUser(db, a.uid, (tx) => tx.query(
    "insert into proposal_versions (code, company_id, version, snapshot, created_by) values ('aupd0002', $1, 3, '{\"kw\":9}', $2)", [a.co, a.uid]));
  assert.equal(add.ok, true, add.error?.message);
  // the same number twice: refused (unique (code, version))
  const dup = await tryAsUser(db, a.uid, (tx) => tx.query(
    "insert into proposal_versions (code, company_id, version, snapshot) values ('aupd0002', $1, 3, '{}')", [a.co]));
  assert.equal(dup.ok, false);
  assert.equal(dup.error.code, "23505");
  // a version filed under another workspace: refused by the policy
  const other = await tryAsUser(db, a.uid, (tx) => tx.query(
    "insert into proposal_versions (code, company_id, version, snapshot) values ('bold0001', $1, 2, '{}')", [b.co]));
  assert.equal(other.ok, false);
  assert.equal(other.error.code, "42501");

  // change or remove: no policy allows it, so nothing is touched
  const upd = await asUser(db, a.uid, (tx) => tx.query("update proposal_versions set snapshot = '{}'::jsonb where code = 'aold0001'"));
  const del = await asUser(db, a.uid, (tx) => tx.query("delete from proposal_versions where code = 'aold0001'"));
  assert.equal(upd.affectedRows, 0);
  assert.equal(del.affectedRows, 0);
  const still = await asAdmin(db, async (tx) => (await tx.query("select snapshot from proposal_versions where code = 'aold0001'")).rows[0].snapshot);
  assert.deepEqual(still, { kw: 6.16, price: 3.62 }, "the signed version is as it was");
  await db.close();
});

test("the PDF and decline events are accepted, other kinds still refused; the introduction is at most 600 characters", async () => {
  const db = await installerDb();
  const ids = await seed(db);
  await db.exec(sql("add-proposal-versions.sql"));
  const ev = (kind) => db.query("insert into proposal_events (code, company_id, kind, meta) values ('aupd0002', $1, $2, '{}')", [ids.a.co, kind]);
  for (const k of ["open", "accept", "request", "section", "option", "pdf", "decline"]) await ev(k);
  await assert.rejects(() => ev("bogus"), /proposal_events_kind_check/);
  await db.query("update projects set offer_intro = $1 where id = $2", ["a".repeat(600), ids.a.pj]);
  await assert.rejects(() => db.query("update projects set offer_intro = $1 where id = $2", ["a".repeat(601), ids.a.pj]), /projects_offer_intro_check/);
  await db.close();
});
