// lib/my/rls.test.js: the consumer migration (supabase/consumer/001_my_voltmira.sql) run by a REAL Postgres (PGlite), and row level security
// exercised as PostgREST would: the `authenticated` role with a JWT subject, or `anon` with none. These tests prove that the POLICIES, GRANTS,
// KEYS and CONSTRAINTS in the SQL file isolate one person's data from another's. They do not prove Supabase Auth, PostgREST or any setting
// of the real project: that needs the staging project (docs/features/my-voltmira.md lists exactly what is still unproven).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createConsumerDb, addUser, asUser, asAdmin, tryAsUser, migrationFiles, MIGRATIONS_DIR, SUPABASE_BOOTSTRAP } from "./testing/pgliteDb.js";

let db, A, B;
const sha = (n) => String(n).padStart(64, "0").replace(/[^0-9a-f]/g, "a").slice(-64);
const prop = (tx, o = {}) => tx.query("insert into public.properties (name, category) values ($1, $2) returning id", [o.name || "Casa mea", o.category || "residential"]);
const analysis = (tx, o = {}) => tx.query(
  "insert into public.analyses (kind, inputs, results, method_version, attest_id, property_id, title) values ($1, $2, $3, $4, $5, $6, $7) returning id",
  [o.kind || "discover", JSON.stringify(o.inputs || { address: "x" }), JSON.stringify(o.results || { payback: 5 }), "econ 1", o.attest || sha(Math.random().toString(16).slice(2)), o.property || null, o.title || null],
);

before(async () => {
  db = await createConsumerDb();
  A = await addUser(db, "a@example.test");
  B = await addUser(db, "b@example.test");
});
after(async () => { await db.close(); });

test("the migration applies to a fresh database and can be run a second time without error", async () => {
  assert.ok(migrationFiles().includes("001_my_voltmira.sql"));
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, "001_my_voltmira.sql"), "utf8");
  await db.exec(sql);   // a second run: every statement is idempotent
  const t = await db.query("select table_name from information_schema.tables where table_schema = 'public' order by 1");
  // 001's four, and 002's four (supabase/consumer/002_my_home.sql)
  assert.deepEqual(t.rows.map((r) => r.table_name), ["analyses", "consumer_profiles", "home_bills", "home_items", "home_readings", "properties", "question_states", "reports"]);
});

test("the migration touches only its own objects: no existing table is dropped or altered, and there is no destructive statement", () => {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, "001_my_voltmira.sql"), "utf8").replace(/--[^\n]*/g, "");
  assert.ok(!/\bdrop\s+(table|schema|column|database|extension)\b/i.test(sql), "no drop of anything but its own triggers and policies");
  assert.ok(!/\btruncate\b/i.test(sql));
  assert.ok(!/\balter\s+table\s+(?!public\.(consumer_profiles|properties|analyses|reports)\b)/i.test(sql), "alter table only on its own tables");
  for (const m of sql.matchAll(/drop\s+(trigger|policy)\s+if\s+exists\s+\S+\s+on\s+([\w.]+)/gi)) assert.match(m[2], /^public\.(consumer_profiles|properties|analyses|reports)$/);
  // and it never mentions the live project or the installer's tables
  assert.ok(!/grtx|companies|projects|leads|invoices/i.test(sql));
});

test("RLS is on for every consumer table, and anon (a visitor with no sign-in) can neither read nor write any of them", async () => {
  const on = await db.query("select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and relkind = 'r' order by 1");
  assert.deepEqual(on.rows.map((r) => [r.relname, r.relrowsecurity]), [["analyses", true], ["consumer_profiles", true], ["home_bills", true], ["home_items", true], ["home_readings", true], ["properties", true], ["question_states", true], ["reports", true]]);
  for (const table of ["consumer_profiles", "properties", "analyses", "reports", "home_bills", "home_readings", "home_items", "question_states"]) {
    for (const sql of [`select * from public.${table}`, `delete from public.${table}`, `update public.${table} set created_at = now()`]) {
      const r = await tryAsUser(db, null, (tx) => tx.query(sql));
      assert.equal(r.ok, false, `anon must be refused: ${sql}`);
      assert.equal(r.error.code, "42501", "permission denied");
    }
  }
  assert.equal((await tryAsUser(db, null, (tx) => prop(tx))).ok, false);
});

test("a person creates, reads, updates and deletes their own property; the owner is filled in from the sign-in, never from the request", async () => {
  const c = await asUser(db, A, (tx) => prop(tx, { name: "Casa mea" }));
  const id = c.rows[0].id;
  const row = (await asUser(db, A, (tx) => tx.query("select owner_id, name from public.properties where id = $1", [id]))).rows[0];
  assert.equal(row.owner_id, A);
  await asUser(db, A, (tx) => tx.query("update public.properties set name = 'Casa de vara', annual_kwh = 4200, consumption_source = 'user_entered' where id = $1", [id]));
  const after = (await asUser(db, A, (tx) => tx.query("select name, annual_kwh::float as kwh from public.properties where id = $1", [id]))).rows[0];
  assert.deepEqual([after.name, after.kwh], ["Casa de vara", 4200]);
  const del = await asUser(db, A, (tx) => tx.query("delete from public.properties where id = $1 returning id", [id]));
  assert.equal(del.rows.length, 1);
});

test("one person cannot read, change or delete another's property, cannot see that it exists, and cannot create one in their name", async () => {
  const id = (await asUser(db, A, (tx) => prop(tx, { name: "Private" }))).rows[0].id;
  assert.equal((await asUser(db, B, (tx) => tx.query("select * from public.properties where id = $1", [id]))).rows.length, 0, "not visible, so existence does not leak");
  assert.equal((await asUser(db, B, (tx) => tx.query("update public.properties set name = 'mine now' where id = $1 returning id", [id]))).rows.length, 0, "an update touches nothing");
  assert.equal((await asUser(db, B, (tx) => tx.query("delete from public.properties where id = $1 returning id", [id]))).rows.length, 0, "a delete touches nothing");
  const forged = await tryAsUser(db, B, (tx) => tx.query("insert into public.properties (owner_id, name, category) values ($1, 'forged', 'farm')", [A]));
  assert.equal(forged.ok, false);
  assert.match(forged.error.message, /row-level security/);
  const still = (await asUser(db, A, (tx) => tx.query("select name from public.properties where id = $1", [id]))).rows[0];
  assert.equal(still.name, "Private", "A's row is untouched");
});

test("the owner of a row, its id and its creation time cannot be changed by the person: those columns are not updatable", async () => {
  const id = (await asUser(db, A, (tx) => prop(tx))).rows[0].id;
  for (const col of ["owner_id = '" + B + "'", "id = gen_random_uuid()", "created_at = now()"]) {
    const r = await tryAsUser(db, A, (tx) => tx.query(`update public.properties set ${col} where id = $1`, [id]));
    assert.equal(r.ok, false, col);
    assert.equal(r.error.code, "42501");
  }
});

test("the shape of a property is enforced by the database: category, name, consumption and its provenance travel together", async () => {
  const bad = [
    ["insert into public.properties (name, category) values ('x', 'castle')", "23514"],
    ["insert into public.properties (name, category) values ('   ', 'farm')", "23514"],
    ["insert into public.properties (name, category, annual_kwh) values ('x', 'farm', 5000)", "23514"],
    ["insert into public.properties (name, category, consumption_source) values ('x', 'farm', 'user_entered')", "23514"],
    ["insert into public.properties (name, category, annual_kwh, consumption_source) values ('x', 'farm', -3, 'user_entered')", "23514"],
    ["insert into public.properties (name, category, annual_kwh, consumption_source) values ('x', 'farm', 5000, 'guessed')", "23514"],
    ["insert into public.properties (name, category, characteristics) values ('x', 'farm', '[1,2]'::jsonb)", "23514"],
    [`insert into public.properties (name, category, equipment) values ('x', 'farm', '{"k":"${"y".repeat(5000)}"}'::jsonb)`, "23514"],
    [`insert into public.properties (name, category) values ('${"n".repeat(81)}', 'farm')`, "23514"],
  ];
  for (const [sql, code] of bad) {
    const r = await tryAsUser(db, A, (tx) => tx.query(sql));
    assert.equal(r.ok, false, sql.slice(0, 80));
    assert.equal(r.error.code, code, sql.slice(0, 80));
  }
  assert.equal((await tryAsUser(db, A, (tx) => tx.query("insert into public.properties (name, category, annual_kwh, consumption_source) values ('ok', 'farm', 5000, 'from_bills')"))).ok, true);
});

test("a person holds at most 25 properties", async () => {
  const U = await addUser(db, "many@example.test");
  await asAdmin(db, (tx) => tx.query("insert into public.properties (owner_id, name, category) select $1, 'p' || g, 'residential' from generate_series(1, 25) g", [U]));
  const r = await tryAsUser(db, U, (tx) => prop(tx));
  assert.equal(r.ok, false);
  assert.match(r.error.message, /limit_reached/);
  // and the limit is per person
  assert.equal((await tryAsUser(db, B, (tx) => prop(tx))).ok, true);
});

test("a saved analysis belongs to its owner alone; nobody else can read, change, delete or create one in their name", async () => {
  const id = (await asUser(db, A, (tx) => analysis(tx, { kind: "verify", title: "Oferta Solar X" }))).rows[0].id;
  assert.equal((await asUser(db, B, (tx) => tx.query("select id from public.analyses"))).rows.filter((r) => r.id === id).length, 0);
  assert.equal((await asUser(db, B, (tx) => tx.query("update public.analyses set title = 'hijacked' where id = $1 returning id", [id]))).rows.length, 0);
  assert.equal((await asUser(db, B, (tx) => tx.query("delete from public.analyses where id = $1 returning id", [id]))).rows.length, 0);
  const forged = await tryAsUser(db, B, (tx) => tx.query("insert into public.analyses (owner_id, kind, inputs, results, method_version, attest_id) values ($1, 'discover', '{}', '{}', 'v', $2)", [A, sha("f")]));
  assert.equal(forged.ok, false);
  assert.match(forged.error.message, /row-level security/);
  assert.equal((await asUser(db, A, (tx) => tx.query("select title from public.analyses where id = $1", [id]))).rows[0].title, "Oferta Solar X");
});

test("a saved analysis cannot be linked to another person's property (the key includes the owner), nor to a property that does not exist", async () => {
  const mine = (await asUser(db, A, (tx) => prop(tx))).rows[0].id;
  const theirs = (await asUser(db, B, (tx) => prop(tx))).rows[0].id;
  assert.equal((await tryAsUser(db, A, (tx) => analysis(tx, { property: mine }))).ok, true);
  const cross = await tryAsUser(db, A, (tx) => analysis(tx, { property: theirs }));
  assert.equal(cross.ok, false);
  assert.equal(cross.error.code, "23503", "foreign key violation");
  const ghost = await tryAsUser(db, A, (tx) => analysis(tx, { property: "00000000-0000-4000-8000-000000000000" }));
  assert.equal(ghost.error.code, "23503");
  // re-linking an existing analysis obeys the same rule
  const own = (await asUser(db, A, (tx) => analysis(tx))).rows[0].id;
  const relink = await tryAsUser(db, A, (tx) => tx.query("update public.analyses set property_id = $1 where id = $2", [theirs, own]));
  assert.equal(relink.ok, false);
  assert.equal(relink.error.code, "23503");
  assert.equal((await tryAsUser(db, A, (tx) => tx.query("update public.analyses set property_id = $1 where id = $2", [mine, own]))).ok, true);
});

test("the snapshot of a saved analysis is immutable: only its title and property link can change", async () => {
  const id = (await asUser(db, A, (tx) => analysis(tx, { results: { payback: 5.5 } }))).rows[0].id;
  for (const col of ["results = '{}'::jsonb", "inputs = '{}'::jsonb", "findings = '[]'::jsonb", "confidence = '{}'::jsonb", "assumptions = '[]'::jsonb", "sources = '[]'::jsonb", "method_version = 'other'", "attest_id = repeat('b', 64)", "kind = 'verify'", "owner_id = '" + B + "'", "created_at = now()", "summary = '{}'::jsonb"]) {
    const r = await tryAsUser(db, A, (tx) => tx.query(`update public.analyses set ${col} where id = $1`, [id]));
    assert.equal(r.ok, false, col);
    assert.equal(r.error.code, "42501", col);
  }
  assert.equal((await tryAsUser(db, A, (tx) => tx.query("update public.analyses set title = 'Renamed' where id = $1", [id]))).ok, true);
  const row = (await asUser(db, A, (tx) => tx.query("select title, results from public.analyses where id = $1", [id]))).rows[0];
  assert.deepEqual([row.title, row.results.payback], ["Renamed", 5.5]);
});

test("the same attested result is stored once per person: a repeated or retried save collides, and two people may each keep the same result", async () => {
  const attest = sha("same-result");
  assert.equal((await tryAsUser(db, A, (tx) => analysis(tx, { attest }))).ok, true);
  const again = await tryAsUser(db, A, (tx) => analysis(tx, { attest }));
  assert.equal(again.ok, false);
  assert.equal(again.error.code, "23505", "unique violation");
  assert.equal((await tryAsUser(db, B, (tx) => analysis(tx, { attest }))).ok, true, "uniqueness is per owner");
  assert.equal((await tryAsUser(db, A, (tx) => analysis(tx, { attest: "NOT-A-HASH" }))).error.code, "23514");
});

test("an analysis is bounded: its kind, the type of each part and its total size are checked", async () => {
  assert.equal((await tryAsUser(db, A, (tx) => analysis(tx, { kind: "invoice" }))).error.code, "23514");
  assert.equal((await tryAsUser(db, A, (tx) => tx.query("insert into public.analyses (kind, inputs, results, method_version, attest_id) values ('discover', '[]', '{}', 'v', $1)", [sha("t1")]))).error.code, "23514");
  assert.equal((await tryAsUser(db, A, (tx) => analysis(tx, { results: { blob: "x".repeat(700000) } }))).error.code, "23514", "over 600 KB");
});

test("a person holds at most 300 analyses", async () => {
  const U = await addUser(db, "archive@example.test");
  await asAdmin(db, (tx) => tx.query("insert into public.analyses (owner_id, kind, inputs, results, method_version, attest_id) select $1, 'discover', '{}', '{}', 'v', lpad(to_hex(g), 64, '0') from generate_series(1, 300) g", [U]));
  const r = await tryAsUser(db, U, (tx) => analysis(tx));
  assert.equal(r.ok, false);
  assert.match(r.error.message, /limit_reached/);
});

test("deleting a property keeps the analyses made about it, unlinked; deleting an analysis removes its reports", async () => {
  const U = await addUser(db, "keeps@example.test");
  const p = (await asUser(db, U, (tx) => prop(tx))).rows[0].id;
  const a = (await asUser(db, U, (tx) => analysis(tx, { property: p }))).rows[0].id;
  await asUser(db, U, (tx) => tx.query("delete from public.properties where id = $1", [p]));
  const kept = (await asUser(db, U, (tx) => tx.query("select property_id, owner_id from public.analyses where id = $1", [a]))).rows[0];
  assert.deepEqual([kept.property_id, kept.owner_id], [null, U], "the analysis stays, still the person's, no longer linked");
  await asAdmin(db, (tx) => tx.query("insert into public.reports (owner_id, analysis_id, type) values ($1, $2, 'verification')", [U, a]));
  assert.equal((await asUser(db, U, (tx) => tx.query("select * from public.reports"))).rows.length, 1);
  await asUser(db, U, (tx) => tx.query("delete from public.analyses where id = $1", [a]));
  assert.equal((await asUser(db, U, (tx) => tx.query("select * from public.reports"))).rows.length, 0, "the report went with its analysis");
});

test("reports: a person reads their own and nobody else's, and nothing a browser sends can create, change, unlock or delete one", async () => {
  const U = await addUser(db, "rep-a@example.test"), V = await addUser(db, "rep-b@example.test");
  const a = (await asUser(db, U, (tx) => analysis(tx))).rows[0].id;
  const rid = (await asAdmin(db, (tx) => tx.query("insert into public.reports (owner_id, analysis_id, type, status, entitlement_ref) values ($1, $2, 'verification', 'pending', 'pay_123') returning id", [U, a]))).rows[0].id;
  assert.equal((await asUser(db, U, (tx) => tx.query("select id from public.reports"))).rows.length, 1);
  assert.equal((await asUser(db, V, (tx) => tx.query("select id from public.reports"))).rows.length, 0);
  for (const sql of [
    `insert into public.reports (owner_id, analysis_id, type) values ('${U}', '${a}', 'comparison')`,
    `update public.reports set status = 'ready' where id = '${rid}'`,
    `update public.reports set entitlement_ref = 'free' where id = '${rid}'`,
    `delete from public.reports where id = '${rid}'`,
  ]) {
    const r = await tryAsUser(db, U, (tx) => tx.query(sql));
    assert.equal(r.ok, false, sql.slice(0, 60));
    assert.equal(r.error.code, "42501");
  }
  // a report can only hang off its OWNER's analysis
  const other = (await asUser(db, V, (tx) => analysis(tx))).rows[0].id;
  const cross = await tryAsUser(db, null, () => null);
  assert.equal(cross.ok, true);
  const bad = await asAdmin(db, (tx) => tx.query("insert into public.reports (owner_id, analysis_id, type) values ($1, $2, 'verification')", [U, other])).then(() => "allowed", (e) => e.code);
  assert.equal(bad, "23503", "even the server cannot attach a report to someone else's analysis");
});

test("profiles: one per person, created and read only by that person, and the language is one of the three offered", async () => {
  const U = await addUser(db, "prof@example.test");
  assert.equal((await tryAsUser(db, U, (tx) => tx.query("insert into public.consumer_profiles (id, lang) values ($1, 'ru')", [U]))).ok, true);
  assert.equal((await tryAsUser(db, B, (tx) => tx.query("insert into public.consumer_profiles (id, lang) values ($1, 'en')", [U]))).ok, false, "nobody creates a profile for another person");
  assert.equal((await asUser(db, B, (tx) => tx.query("select * from public.consumer_profiles where id = $1", [U]))).rows.length, 0);
  assert.equal((await tryAsUser(db, U, (tx) => tx.query("update public.consumer_profiles set lang = 'uk' where id = $1", [U]))).error.code, "23514");
  await asUser(db, U, (tx) => tx.query("update public.consumer_profiles set lang = 'en' where id = $1", [U]));
  const row = (await asUser(db, U, (tx) => tx.query("select lang, updated_at >= created_at as touched from public.consumer_profiles where id = $1", [U]))).rows[0];
  assert.deepEqual([row.lang, row.touched], ["en", true]);
  assert.equal((await tryAsUser(db, U, (tx) => tx.query("update public.consumer_profiles set id = $1 where id = $2", [B, U]))).error.code, "42501");
});

test("the updated_at column moves on every change of a property", async () => {
  const id = (await asUser(db, A, (tx) => prop(tx, { name: "Clock" }))).rows[0].id;
  const t0 = (await asUser(db, A, (tx) => tx.query("select updated_at from public.properties where id = $1", [id]))).rows[0].updated_at;
  await new Promise((r) => setTimeout(r, 15));
  await asUser(db, A, (tx) => tx.query("update public.properties set name = 'Clock 2' where id = $1", [id]));
  const t1 = (await asUser(db, A, (tx) => tx.query("select updated_at from public.properties where id = $1", [id]))).rows[0].updated_at;
  assert.ok(new Date(t1) > new Date(t0));
});

test("the trigger helpers are for triggers only: a signed-in person cannot call them", async () => {
  for (const fn of ["public.vm_touch()", "public.vm_limit_rows()"]) {
    const r = await tryAsUser(db, A, (tx) => tx.query(`select ${fn}`));
    assert.equal(r.ok, false);
    assert.equal(r.error.code, "42501");
  }
});

test("delete_my_data empties the caller's properties, analyses and reports and nobody else's; the sign-in and profile stay", async () => {
  const U = await addUser(db, "wipe@example.test");
  await asUser(db, U, (tx) => tx.query("insert into public.consumer_profiles (id) values ($1)", [U]));
  const p = (await asUser(db, U, (tx) => prop(tx))).rows[0].id;
  const a = (await asUser(db, U, (tx) => analysis(tx, { property: p }))).rows[0].id;
  await asAdmin(db, (tx) => tx.query("insert into public.reports (owner_id, analysis_id, type) values ($1, $2, 'verification')", [U, a]));
  const keep = (await asUser(db, B, (tx) => prop(tx, { name: "B keeps this" }))).rows[0].id;
  await asUser(db, U, (tx) => tx.query("select public.delete_my_data()"));
  const left = async (t) => (await asAdmin(db, (tx) => tx.query(`select count(*)::int as n from public.${t} where owner_id = $1`, [U]))).rows[0].n;
  assert.deepEqual([await left("properties"), await left("analyses"), await left("reports")], [0, 0, 0]);
  assert.equal((await asAdmin(db, (tx) => tx.query("select count(*)::int as n from public.consumer_profiles where id = $1", [U]))).rows[0].n, 1);
  assert.equal((await db.query("select count(*)::int as n from auth.users where id = $1", [U])).rows[0].n, 1, "the sign-in itself is not deleted by delete_my_data");
  assert.equal((await asUser(db, B, (tx) => tx.query("select id from public.properties where id = $1", [keep]))).rows.length, 1, "B's data is untouched");
  assert.equal((await tryAsUser(db, null, (tx) => tx.query("select public.delete_my_data()"))).error.code, "42501", "anon cannot call it");
});

test("delete_my_account removes the caller's sign-in and, through the keys, everything they own; it cannot be aimed at anyone else", async () => {
  const U = await addUser(db, "gone@example.test");
  await asUser(db, U, (tx) => tx.query("insert into public.consumer_profiles (id) values ($1)", [U]));
  const p = (await asUser(db, U, (tx) => prop(tx))).rows[0].id;
  const a = (await asUser(db, U, (tx) => analysis(tx, { property: p }))).rows[0].id;
  await asAdmin(db, (tx) => tx.query("insert into public.reports (owner_id, analysis_id, type) values ($1, $2, 'verification')", [U, a]));
  const bKeeps = (await asUser(db, B, (tx) => prop(tx, { name: "still here" }))).rows[0].id;
  assert.equal((await tryAsUser(db, null, (tx) => tx.query("select public.delete_my_account()"))).error.code, "42501", "anon cannot call it");
  await asUser(db, U, (tx) => tx.query("select public.delete_my_account()"));
  const n = async (sql) => (await db.query(sql, [U])).rows[0].n;   // the superuser connection: it can look at auth.users and behind every policy
  assert.equal(await n("select count(*)::int as n from auth.users where id = $1"), 0);
  assert.equal(await n("select count(*)::int as n from public.consumer_profiles where id = $1"), 0);
  assert.equal(await n("select count(*)::int as n from public.properties where owner_id = $1"), 0);
  assert.equal(await n("select count(*)::int as n from public.analyses where owner_id = $1"), 0);
  assert.equal(await n("select count(*)::int as n from public.reports where owner_id = $1"), 0);
  assert.equal((await asUser(db, B, (tx) => tx.query("select id from public.properties where id = $1", [bKeeps]))).rows.length, 1, "B is untouched");
  // the function has no argument: the only account it can ever delete is the caller's
  const sig = (await db.query("select pg_get_function_arguments(oid) as a from pg_proc where proname = 'delete_my_account'")).rows[0].a;
  assert.equal(sig, "");
});

test("the bootstrap is only what Supabase itself provides: the test harness adds no table of the application's", () => {
  assert.ok(!/public\./.test(SUPABASE_BOOTSTRAP.replace(/grant usage on schema public[^;]*;/, "")));
});

// ---------------------------------------------------------------- 002_my_home.sql: bills, readings, the home file, question states
const HOME = ["home_bills", "home_readings", "home_items", "question_states"];

test("002 touches only its own four tables, never the live project, and runs a second time without error", async () => {
  const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, "002_my_home.sql"), "utf8");
  const sql = raw.replace(/--[^\n]*/g, "");
  assert.ok(!/\bdrop\s+(table|schema|column|database|extension)\b/i.test(sql));
  assert.ok(!/\btruncate\b|\bdelete\s+from\b/i.test(sql));
  assert.ok(!/\balter\s+table\s+(?!public\.(home_bills|home_readings|home_items|question_states)\b)/i.test(sql), "alter table only on its own tables");
  for (const m of sql.matchAll(/drop\s+(trigger|policy)\s+if\s+exists\s+\S+\s+on\s+([\w.]+)/gi)) assert.match(m[2], /^public\.(home_bills|home_readings|home_items|question_states)$/);
  assert.ok(!/grtx|companies|projects|leads|invoices/i.test(sql));
  await db.exec(raw);
});

test("each home row is its owner's alone: B sees, changes and deletes none of A's, and cannot hang a row on A's property or analysis", async () => {
  const pa = (await asUser(db, A, (tx) => prop(tx, { name: "A home" }))).rows[0].id;
  const aa = (await asUser(db, A, (tx) => analysis(tx, { kind: "verify", property: pa }))).rows[0].id;
  await asUser(db, A, async (tx) => {
    await tx.query("insert into public.home_bills (property_id, month, kwh, amount) values ($1, '2026-05-01', 320, 1150)", [pa]);
    await tx.query("insert into public.home_readings (property_id, month, kwh) values ($1, '2026-05-01', 610)", [pa]);
    await tx.query("insert into public.home_items (property_id, kind, maker, serial) values ($1, 'inverter', 'Deye', 'SN-1')", [pa]);
    await tx.query("insert into public.question_states (analysis_id, code, status) values ($1, 'q_itemised', 'asked')", [aa]);
  });
  for (const t of HOME) {
    assert.equal((await asUser(db, B, (tx) => tx.query(`select id from public.${t}`))).rows.length, 0, `B reads none of ${t}`);
    assert.equal((await asUser(db, B, (tx) => tx.query(`delete from public.${t} returning id`))).rows.length, 0, `B deletes none of ${t}`);
    assert.equal((await asUser(db, A, (tx) => tx.query(`select id from public.${t}`))).rows.length >= 1, true, `A still has ${t}`);
  }
  assert.equal((await asUser(db, B, (tx) => tx.query("update public.home_bills set kwh = 1 returning id"))).rows.length, 0);
  // B pointing a row at A's property or analysis: the key includes the owner, so there is no such property for B
  for (const sql of [
    "insert into public.home_bills (property_id, month, kwh, amount) values ($1, '2026-06-01', 1, 1)",
    "insert into public.home_readings (property_id, month, kwh) values ($1, '2026-06-01', 1)",
    "insert into public.home_items (property_id, kind) values ($1, 'panels')",
  ]) assert.equal((await tryAsUser(db, B, (tx) => tx.query(sql, [pa]))).error.code, "23503", sql);
  assert.equal((await tryAsUser(db, B, (tx) => tx.query("insert into public.question_states (analysis_id, code, status) values ($1, 'q_x', 'asked')", [aa]))).error.code, "23503");
  // nor can anyone set another owner
  assert.equal((await tryAsUser(db, B, (tx) => tx.query("insert into public.home_items (owner_id, property_id, kind) values ($1, $2, 'panels')", [A, pa]))).ok, false);
});

test("the shapes the database holds itself to: one bill and one reading a month, a month is its first day, a question code is a code", async () => {
  const p = (await asUser(db, A, (tx) => prop(tx, { name: "shapes" }))).rows[0].id;
  const a = (await asUser(db, A, (tx) => analysis(tx, { kind: "verify", property: p }))).rows[0].id;
  await asUser(db, A, (tx) => tx.query("insert into public.home_bills (property_id, month, kwh, amount) values ($1, '2026-01-01', 400, 1500)", [p]));
  const err = async (sql, args) => (await tryAsUser(db, A, (tx) => tx.query(sql, args))).error?.code;
  assert.equal(await err("insert into public.home_bills (property_id, month, kwh, amount) values ($1, '2026-01-01', 1, 1)", [p]), "23505", "one bill a month");
  assert.equal(await err("insert into public.home_bills (property_id, month, kwh, amount) values ($1, '2026-02-15', 1, 1)", [p]), "23514", "the first of the month");
  assert.equal(await err("insert into public.home_bills (property_id, month, kwh, amount) values ($1, '2026-03-01', -1, 1)", [p]), "23514");
  assert.equal(await err("insert into public.home_bills (property_id, month, kwh, amount, currency) values ($1, '2026-03-01', 1, 1, 'USD')", [p]), "23514");
  assert.equal(await err("insert into public.question_states (analysis_id, code, status) values ($1, 'drop table', 'asked')", [a]), "23514");
  assert.equal(await err("insert into public.question_states (analysis_id, code, status) values ($1, 'q_ok', 'maybe')", [a]), "23514");
  // the snapshot columns are not the person's to change: only the listed ones are granted
  assert.equal(await err("update public.home_bills set property_id = property_id where property_id = $1", [p]), "42501");
  assert.equal(await err("update public.question_states set analysis_id = analysis_id", []), "42501");
});

test("a home row goes with its property or its analysis, and delete_my_data empties them all", async () => {
  const U = await addUser(db, "home@example.test");
  const p = (await asUser(db, U, (tx) => prop(tx))).rows[0].id;
  const a = (await asUser(db, U, (tx) => analysis(tx, { kind: "verify", property: p }))).rows[0].id;
  await asUser(db, U, async (tx) => {
    await tx.query("insert into public.home_bills (property_id, month, kwh, amount) values ($1, '2026-05-01', 320, 1150)", [p]);
    await tx.query("insert into public.home_items (property_id, kind) values ($1, 'panels')", [p]);
    await tx.query("insert into public.question_states (analysis_id, code, status) values ($1, 'q_itemised', 'answered')", [a]);
  });
  await asUser(db, U, (tx) => tx.query("delete from public.analyses where id = $1", [a]));
  assert.equal((await asUser(db, U, (tx) => tx.query("select id from public.question_states"))).rows.length, 0, "the questions go with their check");
  await asUser(db, U, (tx) => tx.query("select public.delete_my_data()"));
  for (const t of HOME) assert.equal((await db.query(`select count(*)::int as n from public.${t} where owner_id = $1`, [U])).rows[0].n, 0, t);
});
