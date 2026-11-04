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
// The project references are public identifiers (they sit in every page's JavaScript), not secrets. Pure apart from
// createClient, which the tests replace. docs/ENVIRONMENTS.md has the setup.
import { createClient } from "@supabase/supabase-js";

/** Supabase projects that hold real data. The consumer platform must never connect to one of them. */
export const KNOWN_PRODUCTION_REFS = ["grtxhoyelfvwnghvlibe"];

/**
 * The project a Supabase URL belongs to: its 20-character reference ("abc…xyz.supabase.co"), "local" for a Supabase started on
 * this machine (the CLI's localhost stack is its own database), or null for anything it cannot tell (a custom domain, a typo).
 */
export function projectRef(url) {
  try {
    const host = new URL(String(url)).hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1") return "local";
    const m = /^([a-z0-9]{20})\.supabase\.co$/.exec(host);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/**
 * Whether the consumer database may be used here, and if not, why.
 * @returns {{ ok: true, ref: string } | { ok: false, reason: "not_configured"|"bad_url"|"is_production"|"no_key", ref?: string }}
 */
export function consumerDbStatus(env = process.env) {
  const url = env.CONSUMER_SUPABASE_URL;
  if (!url) return { ok: false, reason: "not_configured" };
  const ref = projectRef(url);
  if (!ref) return { ok: false, reason: "bad_url" };
  const live = new Set(KNOWN_PRODUCTION_REFS);
  if (env.PRODUCTION_SUPABASE_REF) live.add(String(env.PRODUCTION_SUPABASE_REF).trim().toLowerCase());
  // the installer app's own project is the live one wherever this runs; a local stack is never the live one
  const app = projectRef(env.NEXT_PUBLIC_SUPABASE_URL);
  if (app && app !== "local") live.add(app);
  if (live.has(ref)) return { ok: false, reason: "is_production", ref };
  if (!env.CONSUMER_SUPABASE_SERVICE_ROLE_KEY) return { ok: false, reason: "no_key", ref };
  return { ok: true, ref };
}

function unavailable(reason) {
  const e = new Error("consumer_db_unavailable");
  e.code = "consumer_db_unavailable";
  e.reason = reason;
  return e;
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
