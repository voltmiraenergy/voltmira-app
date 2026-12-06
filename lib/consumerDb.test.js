import { test } from "node:test";
import assert from "node:assert/strict";
import { projectRef, consumerDbStatus, consumerSupabaseAdmin, consumerClientConfig, consumerUserStatus, consumerUserConfig, KNOWN_PRODUCTION_REFS } from "./consumerDb.js";

const LIVE = KNOWN_PRODUCTION_REFS[0];
const STAGING = "abcdefghij0123456789";
const good = { CONSUMER_SUPABASE_URL: `https://${STAGING}.supabase.co`, CONSUMER_SUPABASE_SERVICE_ROLE_KEY: "service-key", CONSUMER_SUPABASE_ANON_KEY: "anon-key" };

test("a project is told by its reference; a local stack is its own; anything else is unknown", () => {
  assert.equal(projectRef(`https://${STAGING}.supabase.co`), STAGING);
  assert.equal(projectRef(`HTTPS://${STAGING.toUpperCase()}.SUPABASE.CO/rest/v1`), STAGING);
  assert.equal(projectRef("http://127.0.0.1:54321"), "local");
  assert.equal(projectRef("http://localhost:54321"), "local");
  assert.equal(projectRef("https://api.example.com"), null, "a custom domain cannot be recognised");
  assert.equal(projectRef("not a url"), null);
  assert.equal(projectRef(undefined), null);
  assert.equal(projectRef("https://short.supabase.co"), null, "references are 20 characters");
});

test("with nothing configured the consumer database is unavailable, and asking for it throws instead of falling back", () => {
  assert.deepEqual(consumerDbStatus({}), { ok: false, reason: "not_configured" });
  assert.throws(() => consumerSupabaseAdmin({}, () => assert.fail("no client may be made")), (e) => e.code === "consumer_db_unavailable" && e.reason === "not_configured");
  // the live keys alone are never enough
  const liveOnly = { NEXT_PUBLIC_SUPABASE_URL: `https://${LIVE}.supabase.co`, SUPABASE_SERVICE_ROLE_KEY: "live-service-key" };
  assert.throws(() => consumerSupabaseAdmin(liveOnly, () => assert.fail("no client may be made")), (e) => e.code === "consumer_db_unavailable");
});

test("the live project is refused even when nothing else says it is live", () => {
  const st = consumerDbStatus({ ...good, CONSUMER_SUPABASE_URL: `https://${LIVE}.supabase.co` });
  assert.equal(st.ok, false);
  assert.equal(st.reason, "is_production");
  assert.throws(() => consumerSupabaseAdmin({ ...good, CONSUMER_SUPABASE_URL: `https://${LIVE}.supabase.co` }, () => assert.fail("no client")), (e) => e.reason === "is_production");
});

test("the project the app itself runs on, and the one named as production, are refused", () => {
  const appSame = consumerDbStatus({ ...good, NEXT_PUBLIC_SUPABASE_URL: `https://${STAGING}.supabase.co` });
  assert.equal(appSame.reason, "is_production", "sharing the app's project is not isolation");
  const named = consumerDbStatus({ ...good, PRODUCTION_SUPABASE_REF: ` ${STAGING.toUpperCase()} ` });
  assert.equal(named.reason, "is_production");
  // a different project from the app's is fine
  assert.equal(consumerDbStatus({ ...good, NEXT_PUBLIC_SUPABASE_URL: `https://${LIVE}.supabase.co`, PRODUCTION_SUPABASE_REF: LIVE }).ok, true);
});

test("a project that cannot be recognised, or has no key, is refused", () => {
  assert.equal(consumerDbStatus({ ...good, CONSUMER_SUPABASE_URL: "https://db.example.com" }).reason, "bad_url");
  assert.equal(consumerDbStatus({ CONSUMER_SUPABASE_URL: good.CONSUMER_SUPABASE_URL }).reason, "no_key");
});

test("an isolated project gives a client that keeps no session, and its public config", () => {
  let args = null;
  const client = consumerSupabaseAdmin(good, (...a) => { args = a; return { fake: true }; });
  assert.deepEqual(client, { fake: true });
  assert.equal(args[0], good.CONSUMER_SUPABASE_URL);
  assert.equal(args[1], "service-key");
  assert.deepEqual(args[2], { auth: { persistSession: false, autoRefreshToken: false } });
  assert.deepEqual(consumerClientConfig(good), { url: good.CONSUMER_SUPABASE_URL, anonKey: "anon-key" });
  assert.throws(() => consumerClientConfig({ ...good, CONSUMER_SUPABASE_ANON_KEY: "" }), (e) => e.reason === "no_anon_key");
});

test("a local Supabase stack is allowed even when the app's own URL is also local", () => {
  const env = { CONSUMER_SUPABASE_URL: "http://127.0.0.1:54321", CONSUMER_SUPABASE_SERVICE_ROLE_KEY: "k", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" };
  assert.deepEqual(consumerDbStatus(env), { ok: true, ref: "local" });
});

// ---- acting AS a signed-in person (My VoltMira): the same refusals, but the anon key is all it asks for
test("acting as a signed-in person refuses the live project in every way the admin door does, and does not need the service-role key", () => {
  const user = { CONSUMER_SUPABASE_URL: good.CONSUMER_SUPABASE_URL, CONSUMER_SUPABASE_ANON_KEY: "anon-key" };
  assert.deepEqual(consumerUserStatus(user), { ok: true, ref: STAGING }, "no service-role key is needed");
  assert.deepEqual(consumerUserStatus({}), { ok: false, reason: "not_configured" });
  assert.equal(consumerUserStatus({ ...user, CONSUMER_SUPABASE_URL: `https://${LIVE}.supabase.co` }).reason, "is_production");
  assert.equal(consumerUserStatus({ ...user, NEXT_PUBLIC_SUPABASE_URL: `https://${STAGING}.supabase.co` }).reason, "is_production", "sharing the app's project is not isolation");
  assert.equal(consumerUserStatus({ ...user, PRODUCTION_SUPABASE_REF: STAGING.toUpperCase() }).reason, "is_production");
  assert.equal(consumerUserStatus({ ...user, CONSUMER_SUPABASE_URL: "https://db.example.com" }).reason, "bad_url", "a project it cannot recognise is refused");
  assert.equal(consumerUserStatus({ CONSUMER_SUPABASE_URL: user.CONSUMER_SUPABASE_URL }).reason, "no_anon_key");
  assert.deepEqual(consumerUserStatus({ CONSUMER_SUPABASE_URL: "http://127.0.0.1:54321", CONSUMER_SUPABASE_ANON_KEY: "k" }), { ok: true, ref: "local" });
  // the live keys alone are never enough
  assert.equal(consumerUserStatus({ NEXT_PUBLIC_SUPABASE_URL: `https://${LIVE}.supabase.co`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "live-anon" }).reason, "not_configured");
});

test("the signed-in person's config is the public URL and anon key and nothing more; an unsafe project throws and never falls back", () => {
  const user = { CONSUMER_SUPABASE_URL: good.CONSUMER_SUPABASE_URL, CONSUMER_SUPABASE_ANON_KEY: "anon-key", CONSUMER_SUPABASE_SERVICE_ROLE_KEY: "service-key" };
  assert.deepEqual(consumerUserConfig(user), { url: good.CONSUMER_SUPABASE_URL, anonKey: "anon-key" }, "the service-role key never travels with it");
  for (const env of [{}, { ...user, CONSUMER_SUPABASE_URL: `https://${LIVE}.supabase.co` }, { ...user, CONSUMER_SUPABASE_ANON_KEY: "" }]) {
    assert.throws(() => consumerUserConfig(env), (e) => e.code === "consumer_db_unavailable");
  }
});

test("the existing admin door is unchanged: it still asks for the service-role key", () => {
  assert.equal(consumerDbStatus({ CONSUMER_SUPABASE_URL: good.CONSUMER_SUPABASE_URL, CONSUMER_SUPABASE_ANON_KEY: "a" }).reason, "no_key");
});

test("the module reads the live app's URL only to compare, and never its keys", async () => {
  const fs = await import("node:fs");
  // the rules (lib/consumerDbStatus.js, which imports nothing) and the client makers (this module) are held to the same rule
  for (const file of ["./consumerDb.js", "./consumerDbStatus.js"]) {
    const code = fs.readFileSync(new URL(file, import.meta.url), "utf8").replace(/\/\/[^\n]*/g, "");
    assert.ok(!/env\.SUPABASE_SERVICE_ROLE_KEY|env\.NEXT_PUBLIC_SUPABASE_ANON_KEY|from\s+["']\.\/supabase/.test(code), `${file}: no live key and no installer client`);
  }
  assert.ok(!/^\s*import\b/m.test(fs.readFileSync(new URL("./consumerDbStatus.js", import.meta.url), "utf8").replace(/\/\/[^\n]*/g, "")), "the rules import nothing, so asking reaches no database library");
});
