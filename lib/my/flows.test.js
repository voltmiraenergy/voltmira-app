// lib/my/flows.test.js: the whole server side of My VoltMira, end to end, over HTTP: the real handlers (lib/my/auth.js, lib/my/api.js), the real
// session library (@supabase/ssr) and the real Supabase client, talking to lib/my/testing/fakeSupabase.js, whose database is a real Postgres
// running the real migration with row level security on. What this does NOT prove: Supabase Auth itself (real e-mails, real rate limits),
// PostgREST itself, or the settings of the staging project. docs/features/my-voltmira.md lists exactly that.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startFakeSupabase } from "./testing/fakeSupabase.js";
import { createSessionClient } from "./client.js";
import { handleAuthStart, handleAuthVerify, handleAuthConfirm, handleLogout, handleSession } from "./auth.js";
import * as api from "./api.js";
import * as repo from "./repo.js";
import { attest } from "./attest.js";
import { assessOffer, cleanInput } from "../assessOffer.js";
import DEMOS from "../../app/_verify/demoData.json" with { type: "json" };

const SECRET = "t".repeat(40);
const ORIGIN = "http://localhost";
let fake, env, logged;
const realConsole = { log: console.log, error: console.error, warn: console.warn, info: console.info };

before(async () => {
  fake = await startFakeSupabase();
  // the e-mailed codes are switched off since 2026-12-24 (sign-in is the address and a password: lib/my/password.test.js); these tests
  // use them to sign people in, so the switch is on here
  env = { CONSUMER_SUPABASE_URL: fake.url, CONSUMER_SUPABASE_ANON_KEY: fake.anonKey, ANALYSIS_SIGNING_SECRET: SECRET, MY_EMAIL_CODE: "on", NODE_ENV: "test" };
  // nothing may be logged by the code under test: record everything printed from now on
  logged = [];
  for (const k of Object.keys(realConsole)) console[k] = (...a) => { logged.push(a.map(String).join(" ")); };
});
after(async () => {
  Object.assign(console, realConsole);
  await fake.close();
});

// ---------------------------------------------------------------- helpers
class Jar {
  constructor() { this.m = new Map(); }
  absorb(res) {
    for (const sc of res.headers.getSetCookie()) {
      const [pair, ...attrs] = sc.split("; ");
      const i = pair.indexOf("=");
      const name = pair.slice(0, i), value = pair.slice(i + 1);
      if (attrs.some((a) => /^Max-Age=0$/i.test(a))) this.m.delete(name); else this.m.set(name, value);
    }
    return res;
  }
  get header() { return [...this.m].map(([k, v]) => `${k}=${v}`).join("; "); }
  has(name) { return this.m.has(name); }
  get names() { return [...this.m.keys()]; }
}
function req(method, path, { body, form, jar, headers = {}, site = "same-origin", origin = ORIGIN } = {}) {
  const h = new Headers({ ...headers });
  if (site) h.set("sec-fetch-site", site);
  if (origin) h.set("origin", origin);
  if (jar && jar.header) h.set("cookie", jar.header);
  let payload;
  if (form) { h.set("content-type", "application/x-www-form-urlencoded"); payload = new URLSearchParams(form).toString(); }
  else if (body !== undefined) { h.set("content-type", "application/json"); payload = JSON.stringify(body); }
  return new Request(ORIGIN + path, { method, headers: h, body: method === "GET" || method === "HEAD" ? undefined : payload });
}
const deps = (over = {}) => ({ env, ip: "203.0.113.7", limited: async () => false, ...over });
const call = async (fn, r, jar, d = deps(), ...rest) => { const res = await fn(r, d, ...rest); if (jar) jar.absorb(res); return res; };
const data = async (res) => { try { return await res.clone().json(); } catch { return null; } };

let seq = 0;
/** Sign a new person in through the real flow (e-mail address -> code -> session cookies). */
async function signIn(label = "u") {
  const email = `${label}${++seq}@example.test`;
  const jar = new Jar();
  assert.equal((await call(handleAuthStart, req("POST", "/api/my/auth/start", { body: { email } }))).status, 200);
  const { code } = fake.mail(email);
  const res = await call(handleAuthVerify, req("POST", "/api/my/auth/verify", { body: { email, code }, jar }), jar);
  assert.equal(res.status, 200, "sign-in");
  return { email, jar, id: (await fake.db.query("select id from auth.users where email = $1", [email])).rows[0].id };
}
const clientFor = (jar) => createSessionClient({ env, getAll: () => [...jar.m].map(([name, value]) => ({ name, value: decodeURIComponent(value) })), setAll: () => {} });

// real engine output, offline (no sun data: the energy checks are incomplete, which is a legitimate assessment)
function realAssessment() {
  const demo = DEMOS.find((d) => d.id === "home");
  const c = demo.check;
  const input = cleanInput({ offer: demo.offer, site: { market: "MD", operator: c.operator, kind: c.kind, profile: c.profile, address: c.address }, use: { kwhYear: c.use } });
  const r = assessOffer({ offer: demo.offer, site: input.site, sun: null, use: input.use, tech: input.tech, assumptions: input.assumptions, climate: null, clipping: null, today: "2026-11-06" });
  assert.ok(r.ok);
  return { inputs: { offer: demo.offer, site: input.site, use: input.use }, result: { assessment: r.assessment, notices: { sun: "no_address", climate: "none", clipping: "none" } }, method: { econ: r.assessment.calc.economics, assess: r.assessment.version, asOf: r.assessment.asOf } };
}
const discover = () => ({
  inputs: { address: "Bd. Stefan cel Mare 1, Chisinau", bill: 900, country: "MD" },
  result: {
    location: "Chisinau", market: "MD", currency: "MDL", recommendedKw: 2.5, annualConsKwh: 3030, prodKwh: 3055, cost: { local: 51975, eur: 2625 }, annualSavings: { local: 8900, eur: 449 },
    payback: { pess: 7, expc: 6, opti: 5 }, confidence: { level: "insufficient", points: 1 },
    evidence: { asOf: "2026-11-05", sun: { source: "PVGIS", api: "5.2", db: "PVGIS-SARAH2", years: "2005-2020" }, tariff: { scheme: "Net billing", retail: 3.75, export: 2.57, currency: "MDL" }, selfUse: { pct: 35 }, model: { name: "flows", calc: "2026-11-05.1" }, bands: {}, cost: {}, consumption: {} },
  },
  method: { econ: "2026-11-05.1", asOf: "2026-11-05" },
});
const signed = (kind, s, over = {}) => ({ attest: attest({ kind, inputs: s.inputs, result: s.result, method: s.method }, { secret: SECRET, ...over }), result: s.result });

// ---------------------------------------------------------------- not available
test("with no consumer project configured every route answers 'unavailable' and nothing is attempted", async () => {
  const off = deps({ env: {} });
  for (const [fn, r] of [
    [handleAuthStart, req("POST", "/x", { body: { email: "a@example.test" } })], [handleAuthVerify, req("POST", "/x", { body: { email: "a@example.test", code: "123456" } })],
    [api.createProperty, req("POST", "/x", { body: { name: "a", category: "farm" } })], [api.saveAnalysis, req("POST", "/x", { body: {} })],
  ]) { const res = await fn(r, off); assert.equal(res.status, 503); assert.deepEqual(await res.json(), { error: "unavailable" }); }
  const s = await (await handleSession(req("GET", "/api/my/session"), off)).json();
  assert.deepEqual(s, { available: false, signedIn: false, canSave: false });
  // and the live project is refused the same way
  const live = deps({ env: { ...env, CONSUMER_SUPABASE_URL: "https://grtxhoyelfvwnghvlibe.supabase.co" } });
  assert.equal((await handleAuthStart(req("POST", "/x", { body: { email: "a@example.test" } }), live)).status, 503);
});

// ---------------------------------------------------------------- sign in
test("start: a plain address gets a code by e-mail; the answer is the same whoever the address is; bad requests are refused before anything is sent", async () => {
  fake.clearOutbox();
  const ok = await call(handleAuthStart, req("POST", "/api/my/auth/start", { body: { email: " New.Person@Example.TEST " } }));
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true });
  assert.equal(fake.outbox.length, 1);
  assert.equal(fake.outbox[0].email, "new.person@example.test", "normalised");
  assert.match(fake.outbox[0].redirectTo, /\/my\/auth\/confirm\?next=%2Fmy$/, "the link lands on the confirm page, bound for the dashboard by default, and always carries a query");
  // where the link leads is the person's own destination, sanitized: another site's address or anything outside the workspace becomes the dashboard
  const ID = "3f2b8c1e-5a4d-4e6f-9b7a-0c1d2e3f4a5b";
  for (const [next, want] of [[`/my/properties/${ID}`, `%2Fmy%2Fproperties%2F${ID}`], ["https://evil.example/my", "%2Fmy"], ["//evil.example", "%2Fmy"], ["/dashboard", "%2Fmy"], ["/my/login", "%2Fmy"], [undefined, "%2Fmy"]]) {
    fake.clearOutbox();
    await call(handleAuthStart, req("POST", "/x", { body: { email: "dest@example.test", next } }));
    assert.ok(fake.outbox[0].redirectTo.endsWith(`/my/auth/confirm?next=${want}`), `${next}: ${fake.outbox[0].redirectTo}`);
  }
  fake.clearOutbox();
  await call(handleAuthStart, req("POST", "/api/my/auth/start", { body: { email: " New.Person@Example.TEST " } }));
  for (const [body, status, error] of [[{ email: "nope" }, 400, "bad_email"], [{}, 400, "bad_email"], [{ email: "a@b.co\r\nBcc: x@y.zz" }, 400, "bad_email"]]) {
    const r = await call(handleAuthStart, req("POST", "/x", { body }));
    assert.deepEqual([r.status, (await r.json()).error], [status, error]);
  }
  assert.equal((await handleAuthStart(req("POST", "/x", { body: { email: "a@example.test" }, site: "cross-site", origin: "https://evil.example" }), deps())).status, 403);
  assert.equal((await handleAuthStart(req("POST", "/x", { body: { email: "a@example.test" }, origin: null, site: null }), deps())).status, 403, "no origin and no fetch metadata");
  assert.equal((await handleAuthStart(req("GET", "/x"), deps())).status, 405);
  assert.equal(fake.outbox.length, 1, "none of the refused requests sent an e-mail");
  const text = new Request(ORIGIN + "/x", { method: "POST", headers: { origin: ORIGIN, "sec-fetch-site": "same-origin", "content-type": "text/plain" }, body: '{"email":"a@example.test"}' });
  assert.equal((await handleAuthStart(text, deps())).status, 400, "JSON only");
});

test("the look-alike's test inbox shows what was 'e-mailed' (a page and a feed), so a developer can sign in locally without a real mailbox", async () => {
  fake.clearOutbox();
  const email = "inbox.person@example.test";
  const r = await call(handleAuthStart, req("POST", "/api/my/auth/start", { body: { email, next: "/my/analyses" } }));
  assert.equal(r.status, 200);
  const feed = await (await fetch(fake.url + "/inbox.json")).json();
  assert.equal(feed.length, 1);
  assert.equal(feed[0].email, email);
  assert.match(feed[0].code, /^\d{6,10}$/);
  assert.ok(feed[0].link.startsWith("http://localhost/my/auth/confirm?next=%2Fmy%2Fanalyses&token_hash="), feed[0].link);
  assert.ok(feed[0].link.endsWith("&type=email"), feed[0].link);
  assert.equal(feed[0].code, fake.mail(email).code, "it is the very code the project would send");
  const page = await fetch(fake.url + "/inbox");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type"), /text\/html/);
  const html = await page.text();
  assert.match(html, /Test inbox/);
  assert.ok(!html.includes(email) && !feed.some((m) => html.includes(m.code)), "the page itself carries no address or code: it reads the feed and writes it with text nodes");
});

test("a form posted from a page that sends no referrer carries Origin: null; the browser's fetch metadata then decides, and a cross-site post is still refused", async () => {
  const post = (headers) => new Request(ORIGIN + "/api/my/auth/logout", { method: "POST", headers: { accept: "text/html", ...headers } });
  assert.equal((await handleLogout(post({ origin: "null", "sec-fetch-site": "same-origin" }), deps())).status, 303, "same-origin by the browser's own word");
  assert.equal((await handleLogout(post({ origin: "null", "sec-fetch-site": "cross-site" }), deps())).status, 403, "a sandboxed or data: page on another site");
  assert.equal((await handleLogout(post({ origin: "null" }), deps())).status, 403, "Origin: null alone proves nothing");
  assert.equal((await handleLogout(post({ origin: "https://evil.example", "sec-fetch-site": "same-origin" }), deps())).status, 403, "a named other site is refused whatever the metadata says");
  assert.equal((await handleLogout(post({ origin: ORIGIN, "sec-fetch-site": "same-origin" }), deps())).status, 303);
});

test("start is rate limited per address of the caller and per e-mail address, and passes on the project's own limit", async () => {
  const keys = [];
  const limited = async (key) => { keys.push(key); return key.startsWith("my:start:ip:"); };
  const r = await handleAuthStart(req("POST", "/x", { body: { email: "rate@example.test" } }), deps({ limited }));
  assert.equal(r.status, 429);
  assert.ok(keys.some((k) => k.startsWith("my:start:ip:203.0.113.7")));
  assert.ok(keys.every((k) => !k.includes("rate@example.test")), "an address is never a limiter key as typed");
  const mail = async (key) => key.startsWith("my:start:mail:");
  assert.equal((await handleAuthStart(req("POST", "/x", { body: { email: "rate@example.test" } }), deps({ limited: mail }))).status, 429);
  const cool = await startFakeSupabase({ cooldownMs: 60_000 });
  try {
    const e2 = { ...env, CONSUMER_SUPABASE_URL: cool.url, CONSUMER_SUPABASE_ANON_KEY: cool.anonKey };
    assert.equal((await handleAuthStart(req("POST", "/x", { body: { email: "twice@example.test" } }), deps({ env: e2 }))).status, 200);
    const second = await handleAuthStart(req("POST", "/x", { body: { email: "twice@example.test" } }), deps({ env: e2 }));
    assert.deepEqual([second.status, (await second.json()).error], [429, "rate_email"]);
  } finally { await cool.close(); }
});

test("verify: the right code signs the person in (HttpOnly session cookie, a plain flag, a profile); a wrong, reused or malformed code does not", async () => {
  const email = "v1@example.test";
  await call(handleAuthStart, req("POST", "/x", { body: { email } }));
  const { code } = fake.mail(email);
  const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
  const jar = new Jar();
  let r = await call(handleAuthVerify, req("POST", "/x", { body: { email, code: wrong }, jar }), jar);
  assert.deepEqual([r.status, (await r.json()).error], [401, "invalid_code"]);
  assert.equal(jar.names.length, 0, "a failed attempt sets no cookie");
  r = await call(handleAuthVerify, req("POST", "/x", { body: { email, code: "12ab56" }, jar }), jar);
  assert.deepEqual([r.status, (await r.json()).error], [400, "bad_code"]);
  r = await call(handleAuthVerify, req("POST", "/x", { body: { email, code: ` ${code.slice(0, 3)} ${code.slice(3)} `, next: "https://evil.example/my" }, jar }), jar);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.deepEqual(body, { ok: true, next: "/my" }, "an off-site next is replaced by the dashboard");
  const setCookies = r.headers.getSetCookie();
  const session = setCookies.filter((c) => c.startsWith("vm-my-auth"));
  assert.ok(session.length >= 1 && session.every((c) => /HttpOnly/.test(c) && /SameSite=Lax/.test(c) && /Path=\//.test(c)), "session cookies are HttpOnly, Lax, site-wide");
  const flag = setCookies.find((c) => c.startsWith("vm_my="));
  assert.ok(flag && !/HttpOnly/.test(flag), "the flag is readable by the static pages");
  assert.equal(r.headers.get("cache-control"), "private, no-store, max-age=0");
  const profile = (await fake.db.query("select p.lang from public.consumer_profiles p join auth.users u on u.id = p.id where u.email = $1", [email])).rows;
  assert.equal(profile.length, 1);
  // a code works once
  const again = await call(handleAuthVerify, req("POST", "/x", { body: { email, code } }), null);
  assert.equal(again.status, 401);
});

test("verify: the profile takes the language the person's browser asked for", async () => {
  const email = "v2@example.test";
  await call(handleAuthStart, req("POST", "/x", { body: { email } }));
  const { code } = fake.mail(email);
  const jar = new Jar();
  await call(handleAuthVerify, req("POST", "/x", { body: { email, code }, jar, headers: { "accept-language": "ru-RU,ru;q=0.9" } }), jar);
  assert.equal((await fake.db.query("select p.lang from public.consumer_profiles p join auth.users u on u.id = p.id where u.email = $1", [email])).rows[0].lang, "ru");
});

test("verify is rate limited per caller and per address", async () => {
  const email = "v3@example.test";
  await call(handleAuthStart, req("POST", "/x", { body: { email } }));
  const keys = [];
  const r = await handleAuthVerify(req("POST", "/x", { body: { email, code: "123456" } }), deps({ limited: async (k) => { keys.push(k); return k.startsWith("my:verify:mail:"); } }));
  assert.equal(r.status, 429);
  assert.ok(keys.every((k) => !k.includes("v3@")));
  assert.equal(fake.mail(email).code.length, 6);
});

test("the e-mailed link: a page press posts the one-time token, which signs the person in on any device and goes where they were going; an old or forged token goes to the login page", async () => {
  const email = "c1@example.test";
  await call(handleAuthStart, req("POST", "/x", { body: { email } }));
  const { tokenHash } = fake.mail(email);
  const jar = new Jar();
  let r = await call(handleAuthConfirm, req("POST", "/api/my/auth/confirm", { form: { token_hash: tokenHash, type: "email", next: `/my/analyses` }, jar }), jar);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/my/analyses");
  assert.ok(jar.has("vm_my") && jar.names.some((n) => n.startsWith("vm-my-auth")));
  // the token is spent
  const jar2 = new Jar();
  r = await call(handleAuthConfirm, req("POST", "/x", { form: { token_hash: tokenHash, next: "/my" }, jar: jar2 }), jar2);
  assert.equal(r.headers.get("location"), "/my/login?error=expired");
  assert.equal(jar2.names.length, 0);
  // a next that leaves the site, a malformed token, a missing body
  await call(handleAuthStart, req("POST", "/x", { body: { email: "c2@example.test" } }));
  r = await call(handleAuthConfirm, req("POST", "/x", { form: { token_hash: fake.mail("c2@example.test").tokenHash, next: "//evil.example" } }), new Jar());
  assert.equal(r.headers.get("location"), "/my");
  for (const form of [{ token_hash: "short" }, { token_hash: "../../etc/passwd/aaaaaaaa" }, {}]) {
    r = await call(handleAuthConfirm, req("POST", "/x", { form }), null);
    assert.equal(r.headers.get("location"), "/my/login?error=expired");
  }
  assert.equal((await handleAuthConfirm(req("POST", "/x", { form: { token_hash: tokenHash }, site: "cross-site", origin: "https://evil.example" }), deps())).status, 403, "a form on another site cannot use it");
  assert.equal((await handleAuthConfirm(req("GET", "/x"), deps())).status, 405, "opening the link (a GET) never uses the token up");
});

test("the code and the link expire", async () => {
  const email = "x1@example.test";
  await call(handleAuthStart, req("POST", "/x", { body: { email } }));
  const { code, tokenHash } = fake.mail(email);
  fake.expireMail(email);
  const r = await call(handleAuthVerify, req("POST", "/x", { body: { email, code } }), null);
  assert.deepEqual([r.status, (await r.json()).error], [401, "invalid_code"]);
  const l = await call(handleAuthConfirm, req("POST", "/x", { form: { token_hash: tokenHash } }), null);
  assert.equal(l.headers.get("location"), "/my/login?error=expired");
});

test("session: nobody is signed in without a cookie; a signed-in person is told so and gets their address back; a forged cookie is cleared", async () => {
  const none = await (await handleSession(req("GET", "/api/my/session"), deps())).json();
  assert.deepEqual(none, { available: true, signedIn: false, canSave: true });
  const u = await signIn("s");
  const res = await call(handleSession, req("GET", "/api/my/session", { jar: u.jar }), u.jar);
  assert.deepEqual(await res.json(), { available: true, signedIn: true, email: u.email, canSave: true });
  assert.equal(res.headers.get("cache-control"), "private, no-store, max-age=0");
  const forged = new Jar();
  forged.m.set("vm-my-auth", "base64-" + Buffer.from(JSON.stringify({ access_token: "a.b.c", refresh_token: "x", expires_at: 9999999999, token_type: "bearer", user: { id: "1" } })).toString("base64url"));
  forged.m.set("vm_my", "1");
  const f = await call(handleSession, req("GET", "/x", { jar: forged }), forged);
  assert.deepEqual(await f.json(), { available: true, signedIn: false, canSave: true });
  assert.equal(forged.names.length, 0, "the stale cookies are cleared");
  const noSecret = await (await handleSession(req("GET", "/x"), deps({ env: { ...env, ANALYSIS_SIGNING_SECRET: "", NODE_ENV: "production" } }))).json();
  assert.equal(noSecret.canSave, false, "production without a signing secret offers no saving");
});

test("logout ends this device's session on the server, clears every cookie, and the old cookies no longer work", async () => {
  const u = await signIn("lo");
  const old = new Jar(); old.m = new Map(u.jar.m);
  const res = await call(handleLogout, req("POST", "/api/my/auth/logout", { jar: u.jar }), u.jar);
  assert.equal(res.status, 200);
  assert.equal(u.jar.names.length, 0, "session and flag cleared");
  const after = await (await handleSession(req("GET", "/x", { jar: old }), deps())).json();
  assert.equal(after.signedIn, false, "the revoked session cannot be used again");
  const html = await handleLogout(req("POST", "/x", { headers: { accept: "text/html" } }), deps());
  assert.equal(html.status, 303);
  assert.equal(html.headers.get("location"), "/my/login");
  assert.equal((await handleLogout(req("POST", "/x", { site: "cross-site", origin: "https://evil.example" }), deps())).status, 403, "nobody can sign you out from another site");
  assert.equal((await handleLogout(req("POST", "/x", { headers: { cookie: "sb-grtxhoyelfvwnghvlibe-auth-token=live" } }), deps())).status, 200);
});

// ---------------------------------------------------------------- properties
test("properties: a signed-in person creates, edits and deletes their own; the database enforces the rest; nobody else can touch them", async () => {
  const a = await signIn("pa"), b = await signIn("pb");
  const make = (jar, body) => call(api.createProperty, req("POST", "/api/my/properties", { body, jar }), jar);
  let r = await make(a.jar, { name: "Casa mea", category: "residential", location: "Chisinau", annualKwh: "4 200", operator: "premier" });
  assert.equal(r.status, 201);
  const { id } = await r.json();
  assert.equal((await fake.db.query("select owner_id from public.properties where id = $1", [id])).rows[0].owner_id, a.id);
  // invalid input is named field by field and nothing is written
  r = await make(a.jar, { name: "", category: "castle", annualKwh: -1 });
  assert.deepEqual([r.status, (await r.json()).fields], [400, { name: "required", category: "invalid", annualKwh: "out_of_range" }]);
  // a body that tries to set the owner is ignored: the owner is the signed-in person
  r = await make(b.jar, { name: "Ferma", category: "farm", owner_id: a.id, ownerId: a.id });
  assert.equal(r.status, 201);
  assert.equal((await fake.db.query("select owner_id from public.properties where id = $1", [(await r.json()).id])).rows[0].owner_id, b.id);
  // update
  r = await call(api.updateProperty, req("PATCH", `/api/my/properties/${id}`, { body: { name: "Casa de vara", category: "residential", annualKwh: 5000 }, jar: a.jar }), a.jar, deps(), id);
  assert.equal(r.status, 200);
  assert.equal((await fake.db.query("select name, annual_kwh::float as k from public.properties where id = $1", [id])).rows[0].k, 5000);
  // B cannot update or delete A's property: not found, as if it did not exist
  r = await call(api.updateProperty, req("PATCH", "/x", { body: { name: "mine", category: "farm" }, jar: b.jar }), b.jar, deps(), id);
  assert.deepEqual([r.status, (await r.json()).error], [404, "not_found"]);
  r = await call(api.deleteProperty, req("DELETE", "/x", { jar: b.jar }), b.jar, deps(), id);
  assert.equal(r.status, 404);
  assert.equal((await fake.db.query("select name from public.properties where id = $1", [id])).rows[0].name, "Casa de vara", "untouched");
  // a malformed id is just not found
  for (const bad of ["not-a-uuid", "../x", `${id}'; drop table properties; --`]) {
    r = await call(api.deleteProperty, req("DELETE", "/x", { jar: a.jar }), a.jar, deps(), bad);
    assert.equal(r.status, 404);
  }
  r = await call(api.deleteProperty, req("DELETE", "/x", { jar: a.jar }), a.jar, deps(), id);
  assert.equal(r.status, 200);
  assert.equal((await fake.db.query("select 1 from public.properties where id = $1", [id])).rows.length, 0);
});

test("every private route refuses a request with no session (401, and the stale cookies are cleared), a cross-site request (403), and a bad body (400)", async () => {
  const anon = new Jar();
  const id = "3f2b8c1e-5a4d-4e6f-9b7a-0c1d2e3f4a5b";
  const routes = [
    [api.createProperty, "POST", {}], [api.updateProperty, "PATCH", {}, id], [api.deleteProperty, "DELETE", undefined, id], [api.saveAnalysis, "POST", {}], [api.patchAnalysis, "PATCH", { title: "x" }, id],
    [api.deleteAnalysis, "DELETE", undefined, id], [api.patchSettings, "PATCH", { lang: "en" }], [api.deleteData, "POST", { confirm: true }], [api.deleteAccount, "POST", { email: "a@b.co" }],
  ];
  const u = await signIn("guard");
  for (const [fn, method, body, ...rest] of routes) {
    const none = await fn(req(method, "/x", { body, jar: anon }), deps(), ...rest);
    assert.equal(none.status, 401, `${fn.name || method} without a session`);
    const xsite = await fn(req(method, "/x", { body, jar: u.jar, site: "cross-site", origin: "https://evil.example" }), deps(), ...rest);
    assert.equal(xsite.status, 403, `${fn.name || method} from another site`);
    const noOrigin = await fn(req(method, "/x", { body, jar: u.jar, origin: null, site: null }), deps(), ...rest);
    assert.equal(noOrigin.status, 403, `${fn.name || method} with no origin`);
  }
  // a forged token is not a session
  const forged = new Jar(); forged.m.set("vm-my-auth", "base64-" + Buffer.from(JSON.stringify({ access_token: "x.y.z", refresh_token: "r", expires_at: 9999999999, token_type: "bearer", user: { id: "u" } })).toString("base64url"));
  const f = await call(api.createProperty, req("POST", "/x", { body: { name: "a", category: "farm" }, jar: forged }), forged);
  assert.equal(f.status, 401);
  const bad = await call(api.createProperty, req("POST", "/x", { jar: u.jar }), u.jar);
  assert.deepEqual([bad.status, (await bad.json()).error], [400, "bad_request"]);
});

test("a person holds at most 25 properties and the 26th is a clear 'limit reached', not an error", async () => {
  const u = await signIn("cap");
  await fake.db.query("insert into public.properties (owner_id, name, category) select $1, 'p' || g, 'farm' from generate_series(1, 25) g", [u.id]);
  const r = await call(api.createProperty, req("POST", "/x", { body: { name: "one too many", category: "farm" }, jar: u.jar }), u.jar);
  assert.deepEqual([r.status, (await r.json()).error], [409, "limit_reached"]);
});

// ---------------------------------------------------------------- analyses
test("saving an analysis: the signed result becomes the person's, exactly as the engine produced it, with its sources, assumptions and method", async () => {
  const u = await signIn("sv");
  const real = realAssessment();
  const r = await call(api.saveAnalysis, req("POST", "/api/my/analyses", { body: signed("verify", real), jar: u.jar }), u.jar);
  assert.equal(r.status, 201);
  const out = await r.json();
  assert.equal(out.duplicate, false);
  assert.equal(out.url, `/my/analyses/${out.id}`);
  const row = (await fake.db.query("select * from public.analyses where id = $1", [out.id])).rows[0];
  assert.equal(row.owner_id, u.id);
  assert.equal(row.kind, "verify");
  // (assess 2 since 2026-12-11: every finding carries its finding fields)
  assert.match(row.method_version, /^econ 2026-11-05\.1; assess 3; asOf 2026-11-06$/);
  assert.equal(row.schema_version, 1);
  const wire = (v) => JSON.parse(JSON.stringify(v));   // what survives JSON: keys holding undefined are gone
  assert.deepEqual(row.findings, wire(real.result.assessment.records), "the findings are the engine's records, untouched");
  assert.deepEqual(row.confidence, wire(real.result.assessment.confidence));
  assert.deepEqual(row.inputs.use, wire(real.inputs.use));
  assert.ok(row.sources.length >= 1 && row.sources.every((s) => s.name), "sources kept");
  assert.ok(row.assumptions.length >= 1 && row.assumptions.every((a) => a.code), "assumptions kept");
  assert.ok(!("records" in row.results.assessment) && !("confidence" in row.results.assessment), "nothing is stored twice");
  assert.equal(row.summary.worst, ["problem", "attention", "ok", "incomplete"].find((s) => Object.values(row.summary.groups).includes(s)));
  assert.match(row.attest_id, /^[0-9a-f]{64}$/);
  // the whole assessment can be rebuilt from the row, equal to what was saved
  const { assessmentOf } = await import("./snapshots.js");
  assert.deepEqual(assessmentOf(row), wire({ assessment: real.result.assessment, notices: real.result.notices }));
  // and read back through the application's own repository, as the person
  const mine = await repo.getAnalysis(clientFor(u.jar), out.id);
  assert.equal(mine.ok, true);
  assert.equal(mine.row.id, out.id);
});

test("saving a Discover result keeps the estimate, its assumptions and the sun data it rests on", async () => {
  const u = await signIn("dv");
  const d = discover();
  const r = await call(api.saveAnalysis, req("POST", "/x", { body: { ...signed("discover", d), title: "  Casa mea  " }, jar: u.jar }), u.jar);
  assert.equal(r.status, 201);
  const row = (await fake.db.query("select * from public.analyses where id = $1", [(await r.json()).id])).rows[0];
  assert.deepEqual([row.kind, row.title, row.results.recommendedKw, row.inputs.bill], ["discover", "Casa mea", 2.5, 900]);
  assert.deepEqual(row.sources.map((s) => s.name), ["PVGIS 5.2", "tariff: Net billing"]);
  assert.ok(row.assumptions.some((a) => a.code === "self_use"));
  assert.equal(row.summary.payback.expc, 6);
  assert.deepEqual(row.findings, []);
});

test("the same result saved twice (a retry, a double click, a second tab) is stored once; two people may each keep the same result", async () => {
  const u = await signIn("dup"), w = await signIn("dup");
  const body = signed("discover", discover());
  const first = await call(api.saveAnalysis, req("POST", "/x", { body, jar: u.jar }), u.jar);
  const second = await call(api.saveAnalysis, req("POST", "/x", { body, jar: u.jar }), u.jar);
  assert.deepEqual([first.status, second.status], [201, 200]);
  const [a, b] = [await first.json(), await second.json()];
  assert.equal(a.id, b.id);
  assert.equal(b.duplicate, true);
  assert.equal((await fake.db.query("select count(*)::int as n from public.analyses where owner_id = $1", [u.id])).rows[0].n, 1);
  const other = await call(api.saveAnalysis, req("POST", "/x", { body, jar: w.jar }), w.jar);
  assert.equal(other.status, 201);
  assert.notEqual((await other.json()).id, a.id);
});

test("an interrupted save: when the database fails mid-way nothing is half-saved, the answer says so, and the retry succeeds", async () => {
  const u = await signIn("int");
  const body = signed("discover", discover());
  fake.fail({ method: "POST", table: "analyses", status: 500, times: 1 });
  const r1 = await call(api.saveAnalysis, req("POST", "/x", { body, jar: u.jar }), u.jar);
  assert.deepEqual([r1.status, (await r1.json()).error], [503, "unavailable"]);
  assert.equal((await fake.db.query("select count(*)::int as n from public.analyses where owner_id = $1", [u.id])).rows[0].n, 0);
  const r2 = await call(api.saveAnalysis, req("POST", "/x", { body, jar: u.jar }), u.jar);
  assert.equal(r2.status, 201);
  assert.equal((await fake.db.query("select count(*)::int as n from public.analyses where owner_id = $1", [u.id])).rows[0].n, 1);
});

test("a result that was changed, signed by someone else, expired, or is not a result at all is refused and nothing is stored", async () => {
  const u = await signIn("bad");
  const d = discover();
  const count = async () => (await fake.db.query("select count(*)::int as n from public.analyses where owner_id = $1", [u.id])).rows[0].n;
  const edit = signed("discover", d); edit.result = { ...edit.result, payback: { pess: 1, expc: 1, opti: 1 } };
  let r = await call(api.saveAnalysis, req("POST", "/x", { body: edit, jar: u.jar }), u.jar);
  assert.deepEqual([r.status, (await r.json()).error], [400, "bad_attestation"]);
  const swapped = signed("discover", d); swapped.attest = { ...swapped.attest, kind: "verify" };
  assert.equal((await call(api.saveAnalysis, req("POST", "/x", { body: swapped, jar: u.jar }), u.jar)).status, 400);
  const foreign = { attest: attest({ kind: "discover", inputs: d.inputs, result: d.result, method: d.method }, { secret: "z".repeat(40) }), result: d.result };
  assert.equal((await call(api.saveAnalysis, req("POST", "/x", { body: foreign, jar: u.jar }), u.jar)).status, 400);
  const old = signed("discover", d, { now: Date.now() - 25 * 3600 * 1000 });
  r = await call(api.saveAnalysis, req("POST", "/x", { body: old, jar: u.jar }), u.jar);
  assert.deepEqual([r.status, (await r.json()).error], [410, "expired"]);
  for (const body of [{}, { result: d.result }, { attest: null, result: d.result }, { attest: signed("discover", d).attest }]) assert.equal((await call(api.saveAnalysis, req("POST", "/x", { body, jar: u.jar }), u.jar)).status, 400);
  // a validly signed thing that is not a result of the right shape
  const empty = { inputs: { a: 1 }, result: { nothing: true }, method: { v: 1 } };
  r = await call(api.saveAnalysis, req("POST", "/x", { body: signed("verify", empty), jar: u.jar }), u.jar);
  assert.deepEqual([r.status, (await r.json()).error], [400, "bad_request"]);
  // an oversized body
  const huge = signed("discover", { ...d, result: { ...d.result, blob: "x".repeat(800 * 1024) } });
  assert.equal((await call(api.saveAnalysis, req("POST", "/x", { body: huge, jar: u.jar }), u.jar)).status, 400);
  assert.equal(await count(), 0);
  // production without a signing secret saves nothing
  const prod = deps({ env: { ...env, ANALYSIS_SIGNING_SECRET: "", NODE_ENV: "production" } });
  assert.equal((await call(api.saveAnalysis, req("POST", "/x", { body: signed("discover", d), jar: u.jar }), u.jar, prod)).status, 503);
});

test("an analysis can be saved against one of the person's properties, and never against someone else's", async () => {
  const a = await signIn("lk"), b = await signIn("lk");
  const pa = (await (await call(api.createProperty, req("POST", "/x", { body: { name: "A house", category: "residential" }, jar: a.jar }), a.jar)).json()).id;
  const pb = (await (await call(api.createProperty, req("POST", "/x", { body: { name: "B house", category: "residential" }, jar: b.jar }), b.jar)).json()).id;
  const d = discover();
  let r = await call(api.saveAnalysis, req("POST", "/x", { body: { ...signed("discover", d), propertyId: pa }, jar: a.jar }), a.jar);
  assert.equal(r.status, 201);
  const id = (await r.json()).id;
  assert.equal((await fake.db.query("select property_id from public.analyses where id = $1", [id])).rows[0].property_id, pa);
  r = await call(api.saveAnalysis, req("POST", "/x", { body: { ...signed("discover", { ...d, inputs: { ...d.inputs, bill: 901 } }), propertyId: pb }, jar: a.jar }), a.jar);
  assert.deepEqual([r.status, (await r.json()).error], [404, "not_found"], "B's property is not A's to link");
  r = await call(api.saveAnalysis, req("POST", "/x", { body: { ...signed("discover", { ...d, inputs: { ...d.inputs, bill: 902 } }), propertyId: "nope" }, jar: a.jar }), a.jar);
  assert.equal(r.status, 400);
  // re-linking
  assert.equal((await call(api.patchAnalysis, req("PATCH", "/x", { body: { propertyId: pb }, jar: a.jar }), a.jar, deps(), id)).status, 404);
  assert.equal((await call(api.patchAnalysis, req("PATCH", "/x", { body: { propertyId: null, title: "Unlinked" }, jar: a.jar }), a.jar, deps(), id)).status, 200);
  const row = (await fake.db.query("select property_id, title from public.analyses where id = $1", [id])).rows[0];
  assert.deepEqual([row.property_id, row.title], [null, "Unlinked"]);
  assert.equal((await call(api.patchAnalysis, req("PATCH", "/x", { body: {}, jar: a.jar }), a.jar, deps(), id)).status, 400);
  assert.equal((await call(api.patchAnalysis, req("PATCH", "/x", { body: { title: "x".repeat(200) }, jar: a.jar }), a.jar, deps(), id)).status, 400);
});

test("one person's analyses are invisible to another: reading, renaming and deleting find nothing", async () => {
  const a = await signIn("iso"), b = await signIn("iso");
  const id = (await (await call(api.saveAnalysis, req("POST", "/x", { body: signed("discover", discover()), jar: a.jar }), a.jar)).json()).id;
  assert.equal((await repo.getAnalysis(clientFor(b.jar), id)).error, "not_found");
  assert.equal((await repo.listAnalyses(clientFor(b.jar), {})).rows.length, 0);
  assert.equal((await call(api.patchAnalysis, req("PATCH", "/x", { body: { title: "mine" }, jar: b.jar }), b.jar, deps(), id)).status, 404);
  assert.equal((await call(api.deleteAnalysis, req("DELETE", "/x", { jar: b.jar }), b.jar, deps(), id)).status, 404);
  assert.equal((await repo.getAnalysis(clientFor(a.jar), id)).ok, true, "still there for its owner");
  assert.equal((await call(api.deleteAnalysis, req("DELETE", "/x", { jar: a.jar }), a.jar, deps(), id)).status, 200);
  assert.equal((await repo.getAnalysis(clientFor(a.jar), id)).error, "not_found");
});

test("the report of a saved check: off unless switched on; then only its owner gets it, as a PDF made from the row as it was saved", async () => {
  const { savedReportApi } = await import("./savedReport.js");
  const { wordsFor } = await import("../verifyWords.js");
  const a = await signIn("rep"), b = await signIn("rep");
  const id = (await (await call(api.saveAnalysis, req("POST", "/x", { body: signed("verify", realAssessment()), jar: a.jar }), a.jar)).json()).id;
  const dId = (await (await call(api.saveAnalysis, req("POST", "/x", { body: signed("discover", discover()), jar: a.jar }), a.jar)).json()).id;
  let html = null;
  const render = async (h) => { html = h; return new TextEncoder().encode("%PDF-1.7 test"); };
  const on = { ...env, REPORT_PDF: "on" };
  const get = (jar, aid, d) => call(savedReportApi, req("GET", `/api/my/analyses/${aid}/report?lang=en`, { jar }), jar, d, aid);
  // off by default: a 404 like a route that does not exist, before anyone is asked who they are
  assert.equal((await get(a.jar, id, deps({ render }))).status, 404);
  // on: nobody signed in; someone else's id, a saved Discover estimate and a malformed id are all "not found"
  assert.equal((await get(null, id, deps({ env: on, render }))).status, 401);
  assert.equal((await get(b.jar, id, deps({ env: on, render }))).status, 404);
  assert.equal((await get(a.jar, dId, deps({ env: on, render }))).status, 404);
  assert.equal((await get(a.jar, "not-a-uuid", deps({ env: on, render }))).status, 404);
  assert.equal(html, null, "nothing was rendered for any of them");
  // its owner: a PDF, never cached, named after the report code, worded from the row as it was saved
  const res = await get(a.jar, id, deps({ env: on, render }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.match(res.headers.get("cache-control"), /no-store/);
  const row = (await fake.db.query("select attest_id, created_at from public.analyses where id = $1", [id])).rows[0];
  assert.equal(res.headers.get("content-disposition"), `attachment; filename="voltmira-raport-${row.attest_id.slice(0, 8)}.pdf"`);
  assert.equal(new TextDecoder().decode(new Uint8Array(await res.arrayBuffer())), "%PDF-1.7 test");
  assert.ok(html.includes(wordsFor("en")("rp_made_saved", { date: new Date(row.created_at).toISOString().slice(0, 10) })), "it says it was made from a saved check, and when");
  assert.ok(html.includes(row.attest_id.slice(0, 12)), "with the same report code as the check it was saved from");
  // a renderer that fails is a code, not a crash; the limit is per person
  assert.equal((await get(a.jar, id, deps({ env: on, render: async () => { throw new Error("x"); } }))).status, 500);
  let key = null;
  assert.equal((await get(a.jar, id, deps({ env: on, render, limited: async (k) => { key = k; return true; } }))).status, 429);
  assert.equal(key, `my:report:${a.id}`);
});

test("the saved check's report counts toward the site's daily total, waits at the render gate, and a followed link that fails comes back to the check with a reason", async () => {
  const { savedReportApi } = await import("./savedReport.js");
  const { REPORT_EVERYONE_KEY, REPORT_LIMITS } = await import("../offerReportRoute.js");
  const { makeGate } = await import("../renderGate.js");
  const a = await signIn("rg");
  const id = (await (await call(api.saveAnalysis, req("POST", "/x", { body: signed("verify", realAssessment()), jar: a.jar }), a.jar)).json()).id;
  const on = { ...env, REPORT_PDF: "on" };
  let rendered = 0;
  const render = async () => { rendered++; return new TextEncoder().encode("%PDF-1.7 test"); };
  const get = (aid, d, headers = {}, jar = a.jar) => call(savedReportApi, req("GET", `/api/my/analyses/${aid}/report?lang=ro`, { jar, headers }), jar, d, aid);
  // the site's total for the day: the same key and limit as /api/offer-report, and nothing is drawn over it
  const keys = [];
  const over = await get(id, deps({ env: on, render, limited: async (k, max, win) => { keys.push([k, max, win]); return k === REPORT_EVERYONE_KEY; } }));
  assert.equal(over.status, 429);
  assert.deepEqual(keys.at(-1), [REPORT_EVERYONE_KEY, ...REPORT_LIMITS.everyoneDay]);
  assert.equal(rendered, 0);
  // a full gate is a 503 that says when to come back
  const full = makeGate({ max: 0, queue: 0 });
  const busy = await get(id, deps({ env: on, render, gate: full }));
  assert.equal(busy.status, 503);
  assert.equal(busy.headers.get("retry-after"), "30");
  assert.equal((await data(busy)).error, "busy");
  // followed as a link (the page's plain link): back to the saved check with the reason, never a JSON page or a downloaded error
  const nav = { "sec-fetch-mode": "navigate" };
  const back = await get(id, deps({ env: on, render, gate: full }), nav);
  assert.equal(back.status, 303);
  assert.equal(back.headers.get("location"), `/my/analyses/${id}?report=busy`);
  assert.equal((await get(id, deps({ env: on, render: async () => { throw new Error("x"); } }), nav)).headers.get("location"), `/my/analyses/${id}?report=failed`);
  assert.equal((await get(id, deps({ env: on, render, limited: async () => true }), nav)).headers.get("location"), `/my/analyses/${id}?report=rate`);
  assert.equal((await get(id, deps({ env: on, render }), nav, null)).headers.get("location"), `/my/analyses/${id}`, "signed out: back to the page, which asks them to sign in");
  assert.equal((await get("not-a-uuid", deps({ env: on, render }), nav)).headers.get("location"), "/my/analyses");
  // and when it works, the link gets the PDF itself
  const ok = await get(id, deps({ env: on, render }), nav);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "application/pdf");
});

test("deleting a property keeps its analyses unless the person asks for them to go too", async () => {
  const u = await signIn("dp");
  const mk = async (name, bill) => {
    const p = (await (await call(api.createProperty, req("POST", "/x", { body: { name, category: "farm" }, jar: u.jar }), u.jar)).json()).id;
    const d = discover();
    const a = (await (await call(api.saveAnalysis, req("POST", "/x", { body: { ...signed("discover", { ...d, inputs: { ...d.inputs, bill } }), propertyId: p }, jar: u.jar }), u.jar)).json()).id;
    return { p, a };
  };
  const keep = await mk("Keep analyses", 1001), drop = await mk("Drop analyses", 1002);
  assert.equal((await call(api.deleteProperty, req("DELETE", "/x", { jar: u.jar }), u.jar, deps(), keep.p, false)).status, 200);
  assert.equal((await repo.getAnalysis(clientFor(u.jar), keep.a)).row.property_id, null);
  assert.equal((await call(api.deleteProperty, req("DELETE", "/x", { jar: u.jar }), u.jar, deps(), drop.p, true)).status, 200);
  assert.equal((await repo.getAnalysis(clientFor(u.jar), drop.a)).error, "not_found");
});

// ---------------------------------------------------------------- settings and deleting
test("the language is the person's to choose; it is kept on the profile and in the shared cookie, and only the three offered are accepted", async () => {
  const u = await signIn("lang");
  const r = await call(api.patchSettings, req("PATCH", "/api/my/settings", { body: { lang: "en" }, jar: u.jar }), u.jar);
  assert.equal(r.status, 200);
  assert.ok(r.headers.getSetCookie().some((c) => /^voltmira_lang=en;/.test(c) && !/HttpOnly/.test(c) && /Max-Age=31536000/.test(c)));
  assert.equal((await fake.db.query("select lang from public.consumer_profiles where id = $1", [u.id])).rows[0].lang, "en");
  for (const lang of ["uk", "xx", "", null, 5]) assert.equal((await call(api.patchSettings, req("PATCH", "/x", { body: { lang }, jar: u.jar }), u.jar)).status, 400);
});

test("delete my data empties properties, analyses and reports and nothing else; it needs an explicit confirmation", async () => {
  const u = await signIn("wipe"), w = await signIn("wipe");
  await call(api.createProperty, req("POST", "/x", { body: { name: "p", category: "farm" }, jar: u.jar }), u.jar);
  await call(api.saveAnalysis, req("POST", "/x", { body: signed("discover", discover()), jar: u.jar }), u.jar);
  await call(api.createProperty, req("POST", "/x", { body: { name: "w's", category: "farm" }, jar: w.jar }), w.jar);
  assert.equal((await call(api.deleteData, req("POST", "/x", { body: {}, jar: u.jar }), u.jar)).status, 400);
  assert.equal((await call(api.deleteData, req("POST", "/x", { body: { confirm: "yes" }, jar: u.jar }), u.jar)).status, 400);
  assert.equal((await call(api.deleteData, req("POST", "/x", { body: { confirm: true }, jar: u.jar }), u.jar)).status, 200);
  const n = async (t, id) => (await fake.db.query(`select count(*)::int as n from public.${t} where owner_id = $1`, [id])).rows[0].n;
  assert.deepEqual([await n("properties", u.id), await n("analyses", u.id)], [0, 0]);
  assert.equal(await n("properties", w.id), 1, "another person's data is untouched");
  assert.equal((await fake.db.query("select 1 from auth.users where id = $1", [u.id])).rows.length, 1, "the sign-in stays");
  assert.equal((await call(api.deleteData, req("POST", "/x", { body: { confirm: true }, jar: u.jar }), u.jar)).status, 200, "and the person can still sign in");
});

test("delete my account needs the person's own address typed, removes the sign-in and everything under it, and signs them out", async () => {
  const u = await signIn("gone"), w = await signIn("gone");
  await call(api.createProperty, req("POST", "/x", { body: { name: "p", category: "farm" }, jar: u.jar }), u.jar);
  await call(api.saveAnalysis, req("POST", "/x", { body: signed("discover", discover()), jar: u.jar }), u.jar);
  assert.equal((await call(api.deleteAccount, req("POST", "/x", { body: { email: w.email }, jar: u.jar }), u.jar)).status, 400, "another person's address does not confirm");
  assert.equal((await call(api.deleteAccount, req("POST", "/x", { body: {}, jar: u.jar }), u.jar)).status, 400);
  const r = await call(api.deleteAccount, req("POST", "/x", { body: { email: u.email.toUpperCase() }, jar: u.jar }), u.jar);
  assert.equal(r.status, 200);
  assert.equal(u.jar.names.length, 0, "signed out");
  const n = async (sql) => (await fake.db.query(sql, [u.id])).rows[0].n;
  assert.deepEqual([await n("select count(*)::int as n from auth.users where id = $1"), await n("select count(*)::int as n from public.properties where owner_id = $1"), await n("select count(*)::int as n from public.analyses where owner_id = $1")], [0, 0, 0]);
  assert.equal((await fake.db.query("select 1 from auth.users where id = $1", [w.id])).rows.length, 1, "another person is untouched");
});

// ---------------------------------------------------------------- what the code never does
test("the application only ever uses the public anon key and a signed-in person's own token: never a service key, never a request as someone else", async () => {
  assert.ok(fake.requests.length > 20, "the flows above made many database requests");
  assert.ok(fake.requests.every((q) => q.apikey === fake.anonKey), "every request carries the anon key");
  assert.ok(fake.requests.every((q) => q.role === "authenticated" || q.role === "anon"));
  assert.ok(!fake.requests.some((q) => /service/i.test(q.apikey)));
});

test("nothing was logged: no address, code, token or error text reached the console while all of the above ran", () => {
  const joined = logged.join("\n");
  assert.equal(joined, "", `console output: ${joined.slice(0, 300)}`);
});
