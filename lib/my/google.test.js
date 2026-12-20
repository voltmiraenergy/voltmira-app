// lib/my/google.test.js: "Continue with Google" on My VoltMira, end to end over HTTP: the real handlers (lib/my/auth.js handleGoogleStart,
// handleGoogleCallback), the real session library (@supabase/ssr) with its PKCE verifier, and lib/my/testing/fakeSupabase.js, whose local page
// stands in for Google's account chooser. What this does NOT prove: Google itself, or a real project's Google provider settings and allowed
// redirect addresses (those are on the deploy checklist, docs/deploy/deploy-everything.md).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startFakeSupabase } from "./testing/fakeSupabase.js";
import { handleGoogleStart, handleGoogleCallback, handleSession } from "./auth.js";
import { myGoogleOn } from "./env.js";

const ORIGIN = "http://localhost";
let fake, env, logged;
const realConsole = { log: console.log, error: console.error, warn: console.warn, info: console.info };

before(async () => {
  fake = await startFakeSupabase();
  env = { CONSUMER_SUPABASE_URL: fake.url, CONSUMER_SUPABASE_ANON_KEY: fake.anonKey, MY_GOOGLE: "on", NODE_ENV: "test" };
  logged = [];
  for (const k of Object.keys(realConsole)) console[k] = (...a) => { logged.push(a.map(String).join(" ")); };
});
after(async () => {
  Object.assign(console, realConsole);
  await fake.close();
});

class Jar {
  constructor() { this.m = new Map(); this.raw = new Map(); }
  absorb(res) {
    for (const sc of res.headers.getSetCookie()) {
      const [pair, ...attrs] = sc.split("; ");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i), value = pair.slice(i + 1);
      if (attrs.some((a) => /^Max-Age=0$/i.test(a))) { this.m.delete(name); this.raw.delete(name); } else { this.m.set(name, value); this.raw.set(name, sc); }
    }
    return res;
  }
  get header() { return [...this.m].map(([k, v]) => `${k}=${v}`).join("; "); }
  has(name) { return this.m.has(name); }
  get names() { return [...this.m.keys()]; }
}
function get(path, { jar, site = "same-origin", origin = null } = {}) {
  const h = new Headers();
  if (site) h.set("sec-fetch-site", site);
  if (origin) h.set("origin", origin);
  if (jar && jar.header) h.set("cookie", jar.header);
  return new Request(path.startsWith("http") ? path : ORIGIN + path, { method: "GET", headers: h });
}
const deps = (over = {}) => ({ env, ip: "203.0.113.9", limited: async () => false, ...over });
const VERIFIER = "vm-my-auth-code-verifier";

/** Google's part, played by the stand-in: open its chooser page, pick an address (or cancel), and return where it sends the browser. */
async function google(authorizeUrl, { email = "ana.google@example.com", cancel = false } = {}) {
  const page = await fetch(authorizeUrl);
  assert.equal(page.status, 200, "the chooser page opens");
  const flow = /name="flow" value="([0-9a-f]+)"/.exec(await page.text())[1];
  const q = new URLSearchParams({ flow, email });
  if (cancel) q.set("cancel", "1");
  const r = await fetch(`${fake.url}/auth/v1/fake-google/choose?${q}`, { redirect: "manual" });
  assert.equal(r.status, 302);
  return r.headers.get("location");
}

/** Start in a browser (the jar), go through Google, and come back: the callback's response. */
async function roundTrip(jar, { next = "/my/properties", email } = {}) {
  const start = jar.absorb(await handleGoogleStart(get(`/api/my/auth/google?next=${encodeURIComponent(next)}`, { jar }), deps()));
  const back = await google(start.headers.get("location"), { email });
  // Supabase Auth sends the browser back from its own site: a cross-site top-level visit, which carries the Lax cookies
  return { start, back, end: jar.absorb(await handleGoogleCallback(get(back, { jar, site: "cross-site" }), deps())) };
}

test("the switch: Google is offered only with MY_GOOGLE=on and a working consumer project", () => {
  assert.equal(myGoogleOn(env), true);
  assert.equal(myGoogleOn({ ...env, MY_GOOGLE: "" }), false, "off unless asked for");
  assert.equal(myGoogleOn({ MY_GOOGLE: "on" }), false, "no consumer project, no button");
});

test("a whole Google sign-in: start, Google's chooser, back with a session, on the page the person was heading to", async () => {
  const jar = new Jar();
  const { start, back, end } = await roundTrip(jar, { next: "/my/properties" });
  // the start sends the browser to the consumer project's own sign-in service, with a PKCE challenge and the way back
  assert.equal(start.status, 303);
  const to = new URL(start.headers.get("location"));
  assert.equal(to.origin, fake.url);
  assert.equal(to.pathname, "/auth/v1/authorize");
  assert.equal(to.searchParams.get("provider"), "google");
  assert.ok(to.searchParams.get("code_challenge"), "a PKCE challenge");
  assert.equal(to.searchParams.get("prompt"), "select_account", "Google asks which account, every time");
  assert.equal(to.searchParams.get("redirect_to"), `${ORIGIN}/api/my/auth/callback?next=%2Fmy%2Fproperties`);
  // the verifier: in this browser only, unreadable by scripts, short-lived
  const raw = start.headers.getSetCookie().find((c) => c.startsWith(VERIFIER + "="));
  assert.ok(raw, "the verifier cookie is set");
  assert.match(raw, /HttpOnly/);
  assert.match(raw, /SameSite=Lax/);
  assert.match(raw, /Max-Age=600\b/, "ten minutes, not the session's thirty days");
  assert.ok(new URL(back).searchParams.get("code"), "Google's answer carries a one-time code");
  // back: signed in, the flag for the static pages set, the verifier spent and deleted
  assert.equal(end.status, 303);
  assert.equal(end.headers.get("location"), "/my/properties");
  assert.ok(jar.names.some((n) => n === "vm-my-auth" || n.startsWith("vm-my-auth.")), "a session cookie");
  assert.ok(jar.has("vm_my"));
  assert.ok(!jar.has(VERIFIER), "the verifier is gone once used");
  const who = await (await handleSession(get("/api/my/session", { jar }), deps())).json();
  assert.equal(who.signedIn, true);
  // a profile exists for the new person, as after an e-mail sign-in
  const u = await fake.db.query("select p.id from auth.users u join public.consumer_profiles p on p.id = u.id where u.email = $1", ["ana.google@example.com"]);
  assert.equal(u.rows.length, 1);
});

test("the same Google address twice is the same person", async () => {
  const a = new Jar(), b = new Jar();
  await roundTrip(a, { email: "same.person@example.com" });
  await roundTrip(b, { email: "same.person@example.com" });
  const n = await fake.db.query("select count(*)::int as n from auth.users where email = $1", ["same.person@example.com"]);
  assert.equal(n.rows[0].n, 1);
});

test("the code works only in the browser that started: a code sent to another browser signs no one in", async () => {
  const mine = new Jar();
  const start = mine.absorb(await handleGoogleStart(get("/api/my/auth/google?next=/my", { jar: mine }), deps()));
  const back = await google(start.headers.get("location"), { email: "victim@example.com" });
  const other = new Jar();   // no verifier cookie: someone else's browser, handed the link
  const res = other.absorb(await handleGoogleCallback(get(back, { jar: other, site: "cross-site" }), deps()));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/my/login?error=google");
  assert.ok(!other.names.some((n) => n.startsWith("vm-my-auth")), "no session");
  assert.ok(!other.has("vm_my"));
});

test("a code is used once: replaying the way back signs no one in", async () => {
  const jar = new Jar();
  const start = jar.absorb(await handleGoogleStart(get("/api/my/auth/google", { jar }), deps()));
  const keep = jar.header;   // the verifier, before the first use deletes it
  const back = await google(start.headers.get("location"));
  const first = await handleGoogleCallback(get(back, { jar, site: "cross-site" }), deps());
  assert.equal(first.headers.get("location"), "/my");
  const replay = new Jar();
  for (const p of keep.split("; ")) { const i = p.indexOf("="); replay.m.set(p.slice(0, i), p.slice(i + 1)); }
  const again = replay.absorb(await handleGoogleCallback(get(back, { jar: replay, site: "cross-site" }), deps()));
  assert.equal(again.headers.get("location"), "/my/login?error=google");
  assert.ok(!replay.names.some((n) => n === "vm-my-auth" || n.startsWith("vm-my-auth.")));
});

test("cancelling at Google, or no code at all, returns to the sign-in page with a message and nothing kept", async () => {
  const jar = new Jar();
  const start = jar.absorb(await handleGoogleStart(get("/api/my/auth/google", { jar }), deps()));
  const back = await google(start.headers.get("location"), { cancel: true });
  assert.equal(new URL(back).searchParams.get("error"), "access_denied");
  const res = jar.absorb(await handleGoogleCallback(get(back, { jar, site: "cross-site" }), deps()));
  assert.equal(res.headers.get("location"), "/my/login?error=google");
  assert.ok(!jar.has("vm_my"));
  for (const bad of ["/api/my/auth/callback", "/api/my/auth/callback?code=", "/api/my/auth/callback?code=%3Cscript%3E", `/api/my/auth/callback?code=${"a".repeat(300)}`]) {
    const r = await handleGoogleCallback(get(bad, { site: "cross-site" }), deps());
    assert.equal(r.headers.get("location"), "/my/login?error=google", bad);
  }
});

test("where the sign-in may lead afterwards: only a My VoltMira page", async () => {
  for (const [next, want] of [["https://evil.example/x", "/my"], ["//evil.example", "/my"], ["/api/my/session", "/my"], ["/my/login", "/my"], ["/my/settings", "/my/settings"]]) {
    const res = await handleGoogleStart(get(`/api/my/auth/google?next=${encodeURIComponent(next)}`), deps());
    const back = new URL(new URL(res.headers.get("location")).searchParams.get("redirect_to"));
    assert.equal(back.origin + back.pathname, `${ORIGIN}/api/my/auth/callback`, next);
    assert.equal(back.searchParams.get("next"), want, next);
  }
  // and the way back checks again: a doctored next is still made safe
  const jar = new Jar();
  const start = jar.absorb(await handleGoogleStart(get("/api/my/auth/google", { jar }), deps()));
  const back = new URL(await google(start.headers.get("location")));
  back.searchParams.set("next", "https://evil.example/");
  const end = await handleGoogleCallback(get(back.toString(), { jar, site: "cross-site" }), deps());
  assert.equal(end.headers.get("location"), "/my");
});

test("refused: switched off, started from another site, too many tries, a sign-in service that is not the consumer project's", async () => {
  const off = await handleGoogleStart(get("/api/my/auth/google"), deps({ env: { ...env, MY_GOOGLE: "off" } }));
  assert.equal(off.headers.get("location"), "/my/login?error=google");
  assert.equal(off.headers.getSetCookie().length, 0, "nothing set");
  const cross = await handleGoogleStart(get("/api/my/auth/google", { site: "cross-site", origin: "https://evil.example" }), deps());
  assert.equal(cross.headers.get("location"), "/my/login?error=google");
  const rate = await handleGoogleStart(get("/api/my/auth/google"), deps({ limited: async () => true }));
  assert.equal(rate.headers.get("location"), "/my/login?error=rate");
  const post = await handleGoogleStart(new Request(ORIGIN + "/api/my/auth/google", { method: "POST" }), deps());
  assert.equal(post.status, 405);
  // a client that would send the browser anywhere but the consumer project
  const create = () => ({ auth: { signInWithOAuth: async () => ({ data: { url: "https://evil.example/authorize" }, error: null }) } });
  const elsewhere = await handleGoogleStart(get("/api/my/auth/google"), deps({ createSession: create }));
  assert.equal(elsewhere.headers.get("location"), "/my/login?error=google");
  // without a consumer project the way back says so
  const none = await handleGoogleCallback(get("/api/my/auth/callback?code=12345678-aaaa"), deps({ env: { NODE_ENV: "test" } }));
  assert.equal(none.headers.get("location"), "/my/login?error=unavailable");
});

test("nothing is logged: no address, no code, no error text", () => {
  assert.deepEqual(logged, []);
});
