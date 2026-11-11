// lib/my/testing/pgliteDb.js: a REAL Postgres (PGlite, in-process WebAssembly) with the consumer migration applied, for tests only.
//
// WHY. "Mocked authorization tests alone are insufficient to prove database isolation." Until the staging Supabase project exists, this is
// the next best thing to it: the very SQL file that will run on staging (supabase/consumer/*.sql) is executed by a real Postgres, and row
// level security is exercised by switching to the `authenticated` role with a JWT subject, exactly as PostgREST does for a request.
//
// WHAT IS SIMULATED, honestly: the pieces Supabase provides around Postgres. The `auth` schema (a users table and auth.uid()), the three
// roles (anon, authenticated, service_role). NOT simulated and therefore NOT proven by anything that uses this file: Supabase Auth itself
// (e-mails, codes, tokens), PostgREST's request translation, and any setting of the real project. See docs/features/my-voltmira.md.
//
// Never imported by application code (a test checks that).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(HERE, "..", "..", "..", "supabase", "consumer");

/** What a Supabase project already has before our migration runs: the auth schema, auth.uid() and the three roles. */
export const SUPABASE_BOOTSTRAP = `
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  created_at timestamptz not null default now()
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
-- Supabase hands every NEW table, sequence and function in public to anon, authenticated and service_role. Reproduced here so the
-- migration's own revokes are what the tests exercise (without this the harness would be stricter than the real project and hide a missing revoke).
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

/** The migration files, in order. */
export function migrationFiles() {
  return fs.readdirSync(MIGRATIONS_DIR).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
}

/** A fresh database with the Supabase basics and every consumer migration applied. */
export async function createConsumerDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_BOOTSTRAP);
  for (const f of migrationFiles()) await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8"));
  return db;
}

/** Add a person to auth.users (what Supabase Auth does when someone signs in for the first time). */
export async function addUser(db, email) {
  const r = await db.query("insert into auth.users (email) values ($1) returning id", [email]);
  return r.rows[0].id;
}

/**
 * Run `fn(tx)` inside one transaction as a request from `uid` would run: the `authenticated` role with the person's JWT claims set.
 * With uid = null it runs as `anon` (no sign-in). The transaction is rolled back when fn throws.
 */
export async function asUser(db, uid, fn) {
  return db.transaction(async (tx) => {
    const role = uid ? "authenticated" : "anon";
    await tx.query(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(uid ? { sub: uid, role } : { role })]);
    return fn(tx);
  });
}

/**
 * Like asUser, but a refusal is a result, not an exception: { ok: true, value } or { ok: false, error }. A statement the database refuses
 * aborts its transaction, so a test that expects a refusal must run it alone, and this runs exactly one callback per transaction.
 */
export async function tryAsUser(db, uid, fn) {
  try {
    return { ok: true, value: await asUser(db, uid, fn) };
  } catch (error) {
    return { ok: false, error: { code: error && error.code, message: String(error && error.message) } };
  }
}

/** Run as the service role (what the application never does, and what a test uses to look behind the policies). */
export async function asAdmin(db, fn) {
  return db.transaction(async (tx) => {
    await tx.query("set local role service_role");
    return fn(tx);
  });
}
