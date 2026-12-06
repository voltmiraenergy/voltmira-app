// lib/consumerDb.js — the one door to the consumer database, and it fails closed.
//
// WHY. The consumer platform will hold electricity bills, addresses and offers: sensitive personal data. Until 2026-11-02 the
// only Supabase project was the live one, and a developer's .env.local points at it (checked: the public client JavaScript of
// voltmira.com and .env.local name the same project). So nothing about "local" or "development" says the database is
// isolated. This module makes isolation a property of the code, not of anyone's care:
//
//   - consumer code gets a client ONLY from here (never from lib/supabase.js, which is the installer app's live project);
//   - it reads its own variables (CONSUMER_SUPABASE_*), so the live keys can never be picked up by accident;
//   - it refuses a project that is, or may be, the live one: a known production project, the one named in
//     PRODUCTION_SUPABASE_REF, or the one NEXT_PUBLIC_SUPABASE_URL points at (a project it cannot recognise is refused too);
//   - when it refuses, it says so (consumer_db_unavailable) instead of falling back to anything.
//
// The rules themselves (which project is allowed) are in lib/consumerDbStatus.js, which imports nothing, so code that only needs to ASK
// whether the consumer database may be used can do so without reaching a database library; this file re-exports them and adds what makes
// clients. The project references are public identifiers (they sit in every page's JavaScript), not secrets. Pure apart from
// createClient, which the tests replace. docs/ENVIRONMENTS.md has the setup.
import { createClient } from "@supabase/supabase-js";
import { KNOWN_PRODUCTION_REFS, projectRef, consumerDbStatus, consumerUserStatus } from "./consumerDbStatus.js";

export { KNOWN_PRODUCTION_REFS, projectRef, consumerDbStatus, consumerUserStatus };

function unavailable(reason) {
  const e = new Error("consumer_db_unavailable");
  e.code = "consumer_db_unavailable";
  e.reason = reason;
  return e;
}

/** The public URL and anon key for acting as a signed-in person. Throws consumer_db_unavailable unless the project is safe to use. */
export function consumerUserConfig(env = process.env) {
  const st = consumerUserStatus(env);
  if (!st.ok) throw unavailable(st.reason);
  return { url: env.CONSUMER_SUPABASE_URL, anonKey: env.CONSUMER_SUPABASE_ANON_KEY };
}

/** The consumer database with full rights, for server code only. Throws consumer_db_unavailable unless the project is safe to use. */
export function consumerSupabaseAdmin(env = process.env, create = createClient) {
  const st = consumerDbStatus(env);
  if (!st.ok) throw unavailable(st.reason);
  return create(env.CONSUMER_SUPABASE_URL, env.CONSUMER_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** What a browser needs to talk to the consumer database as the signed-in user (the public URL and the anon key). */
export function consumerClientConfig(env = process.env) {
  const st = consumerDbStatus(env);
  if (!st.ok) throw unavailable(st.reason);
  if (!env.CONSUMER_SUPABASE_ANON_KEY) throw unavailable("no_anon_key");
  return { url: env.CONSUMER_SUPABASE_URL, anonKey: env.CONSUMER_SUPABASE_ANON_KEY };
}
