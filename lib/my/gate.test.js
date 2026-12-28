// lib/my/gate.test.js: what the proxy does with a request for a My VoltMira page: send a visitor to the sign-in, keep a session alive, pass the
// sign-in pages and the API through, and decide nothing about who someone is.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startFakeSupabase } from "./testing/fakeSupabase.js";
import { handleAuthStart, handleAuthVerify } from "./auth.js";
import { gateMy, applyCookies } from "./gate.js";
import { parseCookies } from "./cookies.js";

const ORIGIN = "http://localhost";
let live, short, gone, envLive, envShort, envGone;

before(async () => {
  live = await startFakeSupabase();                          // access tokens that last an hour
  short = await startFakeSupabase({ accessTtlSec: 30 });     // access tokens that are already inside the renewal margin
  gone = await startFakeSupabase({ accessTtlSec: 1 });       // access tokens that really run out within a moment
  // MY_EMAIL_CODE=on: this test signs in with an e-mailed code, kept behind that switch since the password sign-in (2026-12-24)
  const mk = (f) => ({ CONSUMER_SUPABASE_URL: f.url, CONSUMER_SUPABASE_ANON_KEY: f.anonKey, MY_EMAIL_CODE: "on", NODE_ENV: "test" });
  envLive = mk(live); envShort = mk(short); envGone = mk(gone);
});
after(async () => { await live.close(); await short.close(); await gone.close(); });

const post = (path, body, cookie) => new Request(ORIGIN + path, { method: "POST", headers: { origin: ORIGIN, "sec-fetch-site": "same-origin", "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
async function signIn(fake, env, email) {
  const d = { env, ip: "1.1.1.1", limited: async () => false };
  assert.equal((await handleAuthStart(post("/api/my/auth/start", { email }), d)).status, 200);
  const res = await handleAuthVerify(post("/api/my/auth/verify", { email, code: fake.mail(email).code }), d);
  assert.equal(res.status, 200);
  const jar = new Map();
  for (const sc of res.headers.getSetCookie()) { const [pair] = sc.split("; "); const i = pair.indexOf("="); jar.set(pair.slice(0, i), pair.slice(i + 1)); }
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

test("a visitor with no session is sent to the sign-in page, which remembers where they were going; the sign-in pages and the API pass through", async () => {
  const g = (path, cookieHeader = null, env = envLive) => gateMy({ path, cookieHeader, env });
  assert.deepEqual(await g("/my"), { action: "redirect", location: "/my/login", cookies: [] }, "the dashboard is the default: no next");
  assert.equal((await g("/my/properties")).location, "/my/login?next=%2Fmy%2Fproperties");
  assert.equal((await g("/my/analyses/3f2b8c1e-5a4d-4e6f-9b7a-0c1d2e3f4a5b")).location, "/my/login?next=%2Fmy%2Fanalyses%2F3f2b8c1e-5a4d-4e6f-9b7a-0c1d2e3f4a5b");
  assert.equal((await g("/my/unknown/place")).location, "/my/login", "an unknown path is not remembered");
  assert.equal((await g("/my/properties", "voltmira_lang=ro; sb-grtxhoyelfvwnghvlibe-auth-token=live")).action, "redirect", "the installer app's session is not a My VoltMira session");
  for (const open of ["/my/login", "/my/auth/confirm", "/api/my/session", "/api/my/properties", "/api/my/auth/start", "/dashboard", "/", "/verify"]) assert.deepEqual(await g(open), { action: "pass" }, open);
  // a file is not a page: it is never answered with a redirect to the sign-in page
  for (const file of ["/my/anything.css", "/my/x.js", "/my/photo.png"]) assert.deepEqual(await g(file), { action: "pass" }, file);
});

test("with the consumer project not configured, or unsafe, every private page goes to the sign-in page, which says so", async () => {
  for (const env of [{}, { CONSUMER_SUPABASE_URL: "https://grtxhoyelfvwnghvlibe.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k" }]) {
    const r = await gateMy({ path: "/my/properties", cookieHeader: "vm-my-auth=x", env });
    assert.deepEqual([r.action, r.location], ["redirect", "/my/login?next=%2Fmy%2Fproperties"]);
  }
});

test("a valid session passes untouched", async () => {
  const cookie = await signIn(live, envLive, "g1@example.test");
  const r = await gateMy({ path: "/my/analyses", cookieHeader: cookie, env: envLive });
  assert.deepEqual(r, { action: "pass" });
});

test("a session whose access token has run out is renewed, the new cookies are written, and the page rendered in the same request is given them", async () => {
  const cookie = await signIn(short, envShort, "g2@example.test");
  const r = await gateMy({ path: "/my", cookieHeader: cookie, env: envShort });
  assert.equal(r.action, "pass");
  assert.ok(r.cookies.length >= 1 && r.cookies.every((c) => c.name.startsWith("vm-my-auth") && c.options.httpOnly === true && c.options.sameSite === "lax"), "renewed session cookies, HttpOnly");
  const forwarded = parseCookies(r.forwardCookie);
  const oldSession = parseCookies(cookie).filter((c) => c.name.startsWith("vm-my-auth"));
  const newSession = forwarded.filter((c) => c.name.startsWith("vm-my-auth"));
  assert.notDeepEqual(newSession, oldSession, "the request now carries the renewed session");
  assert.ok(forwarded.some((c) => c.name === "vm_my"), "other cookies are kept");
  // the renewed session is a working one (the old refresh token is spent)
  const again = await gateMy({ path: "/my", cookieHeader: r.forwardCookie, env: envShort });
  assert.equal(again.action, "pass");
});

test("a session that Supabase no longer knows (signed out elsewhere, revoked) goes to the sign-in page with its cookies cleared once its access token has run out", async () => {
  // The stand-in's tokens end on a whole second, so one that lasts "a second" can have only milliseconds left. Begun just after a second
  // starts, it has nearly all of it (this test failed about one run in twelve before).
  await new Promise((r) => setTimeout(r, 1010 - (Date.now() % 1000)));
  const cookie = await signIn(gone, envGone, "g3@example.test");
  gone.revokeAllSessions();
  // while the access token is still good the library keeps handing the session out; the page then asks Supabase (getUser), which refuses a revoked session
  const early = await gateMy({ path: "/my/reports", cookieHeader: cookie, env: envGone });
  assert.equal(early.action, "pass", "the proxy never decides who someone is");
  await new Promise((r) => setTimeout(r, 1300));
  const r = await gateMy({ path: "/my/reports", cookieHeader: cookie, env: envGone });
  assert.equal(r.action, "redirect");
  assert.equal(r.location, "/my/login?next=%2Fmy%2Freports");
  assert.ok(r.cookies.length >= 2 && r.cookies.every((c) => c.options.maxAge === 0 && c.value === ""), "every cookie cleared");
  assert.ok(r.cookies.some((c) => c.name === "vm_my"), "including the flag");
});

test("a malformed or forged session cookie is a missing session, never a crash", async () => {
  for (const cookie of ["vm-my-auth=", "vm-my-auth=garbage", "vm-my-auth.0=base64-%%%", `vm-my-auth=base64-${Buffer.from("{").toString("base64url")}`]) {
    const r = await gateMy({ path: "/my", cookieHeader: cookie, env: envLive });
    assert.equal(r.action, "redirect", cookie);
  }
});

test("applyCookies: a written cookie replaces the old one, a cleared one is dropped, the rest is kept", () => {
  const jar = parseCookies("a=1; vm-my-auth.0=old0; vm-my-auth.1=old1; voltmira_lang=ro");
  const h = applyCookies(jar, [{ name: "vm-my-auth.0", value: "new0", options: {} }, { name: "vm-my-auth.1", value: "", options: { maxAge: 0 } }, { name: "b", value: "x y", options: {} }]);
  assert.deepEqual(parseCookies(h), [{ name: "a", value: "1" }, { name: "vm-my-auth.0", value: "new0" }, { name: "voltmira_lang", value: "ro" }, { name: "b", value: "x y" }]);
});
