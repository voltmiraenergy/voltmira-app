// lib/consumerDbStatus.js: whether the consumer database may be used here, and which project it may never be. Pure: it imports nothing and makes no
// client, so code that only needs to ASK (the Verify route deciding whether a result can be saved, the homepage deciding whether to offer My VoltMira)
// can import it without reaching a database library. lib/consumerDb.js re-exports all of it and adds the functions that make clients.
//
// The project references are public identifiers (they sit in every page's JavaScript), not secrets. docs/ENVIRONMENTS.md has the setup.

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
  if (liveRefs(env).has(ref)) return { ok: false, reason: "is_production", ref };
  if (!env.CONSUMER_SUPABASE_SERVICE_ROLE_KEY) return { ok: false, reason: "no_key", ref };
  return { ok: true, ref };
}

/** Every project reference that holds real data here: the known ones, the one named in PRODUCTION_SUPABASE_REF, the installer app's own. */
function liveRefs(env) {
  const live = new Set(KNOWN_PRODUCTION_REFS);
  if (env.PRODUCTION_SUPABASE_REF) live.add(String(env.PRODUCTION_SUPABASE_REF).trim().toLowerCase());
  // the installer app's own project is the live one wherever this runs; a local stack is never the live one
  const app = projectRef(env.NEXT_PUBLIC_SUPABASE_URL);
  if (app && app !== "local") live.add(app);
  return live;
}

/**
 * Whether the consumer database may be used to act AS a signed-in person (My VoltMira): the same refusals as consumerDbStatus, applied to
 * the same project, but it asks for the public anon key and NOT for the service-role key. The signed-in person's own token does the work
 * and row level security is the authorization, so the application never needs a key that bypasses it.
 * @returns {{ ok: true, ref: string } | { ok: false, reason: "not_configured"|"bad_url"|"is_production"|"no_anon_key", ref?: string }}
 */
export function consumerUserStatus(env = process.env) {
  const url = env.CONSUMER_SUPABASE_URL;
  if (!url) return { ok: false, reason: "not_configured" };
  const ref = projectRef(url);
  if (!ref) return { ok: false, reason: "bad_url" };
  if (liveRefs(env).has(ref)) return { ok: false, reason: "is_production", ref };
  if (!env.CONSUMER_SUPABASE_ANON_KEY) return { ok: false, reason: "no_anon_key", ref };
  return { ok: true, ref };
}
