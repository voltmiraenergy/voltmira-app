// lib/my/password.test.js: signing in to My VoltMira with an e-mail address and a password (2026-12-24, the user: "make it email with password,
// something easy to do, use the studio login as an example"; a new account confirms its address once, by a link: the user's choice). The real
// handlers (lib/my/auth.js), the real session library and the real Supabase client, talking to lib/my/testing/fakeSupabase.js over HTTP.
// What this does NOT prove: Supabase Auth itself (its e-mails, its rate limits, its password rules, its CAPTCHA check) or a real project's settings.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startFakeSupabase } from "./testing/fakeSupabase.js";
import { handleSignUp, handlePasswordSignIn, handleResend, handleForgot, handlePasswordSet, handleAuthConfirm, handleAuthStart, handleAuthVerify, handleSession } from "./auth.js";
import { cleanPassword } from "./validate.js";
import { passwordScore, PASSWORD_MIN } from "./passwordStrength.js";
import { safeMyNext, PATHS } from "./paths.js";

const ORIGIN = "http://localhost";
let fake, env, logged;
const realConsole = { log: console.log, error: console.error, warn: console.warn, info: console.info };

before(async () => {
  fake = await startFakeSupabase();
  env = { CONSUMER_SUPABASE_URL: fake.url, CONSUMER_SUPABASE_ANON_KEY: fake.anonKey, ANALYSIS_SIGNING_SECRET: "t".repeat(40), NODE_ENV: "test" };
  logged = [];
  for (const k of Object.keys(realConsole)) console[k] = (...a) => { logged.push(a.map(String).join(" ")); };
});
after(async () => {
  Object.assign(console, realConsole);
  await fake.close();
});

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
  get names() { return [...this.m.keys()]; }
}
function req(method, path, { body, form, jar, site = "same-origin", origin = ORIGIN } = {}) {
  const h = new Headers();
  if (site) h.set("sec-fetch-site", site);
  if (origin) h.set("origin", origin);
  if (jar && jar.header) h.set("cookie", jar.header);
  let payload;
  if (form) { h.set("content-type", "application/x-www-form-urlencoded"); payload = new URLSearchParams(form).toString(); }
  else if (body !== undefined) { h.set("content-type", "application/json"); payload = JSON.stringify(body); }
  return new Request(ORIGIN + path, { method, headers: h, body: method === "GET" ? undefined : payload });
}
const deps = (over = {}) => ({ env, ip: "203.0.113.9", limited: async () => false, ...over });
const call = async (fn, r, jar, d = deps()) => { const res = await fn(r, d); if (jar) jar.absorb(res); return res; };
const body = async (res) => { try { return await res.clone().json(); } catch { return null; } };
const PW = "Soare-pe-acoperis-2026";

let seq = 0;
const newAddress = (label = "p") => `${label}${++seq}@example.test`;
/** The confirm page's press, for the newest link of one kind sent to an address. */
async function pressLink(email, kind, jar, next = "/my") {
  const m = fake.mail(email, kind);
  assert.ok(m, `a ${kind} e-mail went to ${email}`);
  const type = kind === "signup" ? "signup" : kind === "recovery" ? "recovery" : "email";
  return call(handleAuthConfirm, req("POST", "/api/my/auth/confirm", { form: { token_hash: m.tokenHash, type, next }, jar }), jar);
}
/** A confirmed account, made through the real flow: sign up, then the link. */
async function account(label = "acc") {
  const email = newAddress(label);
  assert.equal((await call(handleSignUp, req("POST", "/api/my/auth/signup", { body: { email, password: PW } }))).status, 200);
  const res = await pressLink(email, "signup", new Jar());
  assert.equal(res.status, 303);
  return email;
}
const signIn = (email, password, jar = new Jar(), d = deps()) => call(handlePasswordSignIn, req("POST", "/api/my/auth/signin", { body: { email, password, next: "/my/analyses" }, jar }), jar, d);

// ---------------------------------------------------------------- the rules
test("a password is taken exactly as typed, 8 characters to 72 bytes, and its strength is advice from 0 to 3", () => {
  assert.equal(PASSWORD_MIN, 8);
  assert.equal(cleanPassword("1234567"), null);
  assert.equal(cleanPassword("12345678"), "12345678");
  assert.equal(cleanPassword("  spaces  "), "  spaces  ", "never trimmed");
  assert.equal(cleanPassword("ș".repeat(36)), "ș".repeat(36), "36 two-byte letters are 72 bytes");
  assert.equal(cleanPassword("ș".repeat(37)), null, "74 bytes is more than Supabase Auth reads");
  assert.equal(cleanPassword(12345678), null);
  assert.deepEqual(["", "short", "abcdefgh", "abcdefghijkl", "Abcdefgh1", "Abcdefghijk1"].map(passwordScore), [0, 0, 1, 2, 2, 3]);
  assert.equal(passwordScore("Șoareleee1"), 2, "a Romanian capital counts as a capital");
});

test("the e-mailed codes of the first version are switched off unless MY_EMAIL_CODE=on: start and verify answer 404 and send nothing", async () => {
  fake.clearOutbox();
  const start = await call(handleAuthStart, req("POST", "/api/my/auth/start", { body: { email: newAddress("code") } }));
  assert.deepEqual([start.status, (await body(start)).error], [404, "off"]);
  const verify = await call(handleAuthVerify, req("POST", "/api/my/auth/verify", { body: { email: "a@example.test", code: "123456" } }));
  assert.equal(verify.status, 404);
  assert.equal(fake.outbox.length, 0);
  const on = deps({ env: { ...env, MY_EMAIL_CODE: "on" } });
  assert.equal((await call(handleAuthStart, req("POST", "/x", { body: { email: newAddress("code") } }), null, on)).status, 200, "and back with the switch");
});

// ---------------------------------------------------------------- creating an account
test("sign-up: a new address gets one e-mail with a link to the confirm page, and no session yet; a short or over-long password is refused before anything is sent", async () => {
  fake.clearOutbox();
  const email = newAddress("new");
  const jar = new Jar();
  const r = await call(handleSignUp, req("POST", "/api/my/auth/signup", { body: { email: ` ${email.toUpperCase()} `, password: PW, next: "/my/analyses" }, jar }), jar);
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, confirm: true });
  assert.deepEqual(jar.names, [], "no cookie: the account opens with the link");
  assert.equal(fake.outbox.length, 1);
  assert.deepEqual([fake.outbox[0].email, fake.outbox[0].kind, fake.outbox[0].type], [email, "signup", "signup"]);
  assert.match(fake.outbox[0].redirectTo, /\/my\/auth\/confirm\?next=%2Fmy%2Fanalyses$/, "the link lands on the confirm page, bound where the person was going");
  assert.ok(await fake.isUnconfirmed(email));
  for (const [b, status, error] of [
    [{ email: newAddress(), password: "short" }, 400, "bad_password"], [{ email: newAddress(), password: "ș".repeat(37) }, 400, "bad_password"],
    [{ email: newAddress() }, 400, "bad_password"], [{ email: "nope", password: PW }, 400, "bad_email"], [{ password: PW }, 400, "bad_email"],
  ]) {
    const x = await call(handleSignUp, req("POST", "/x", { body: b }));
    assert.deepEqual([x.status, (await body(x)).error], [status, error], JSON.stringify(b));
  }
  assert.equal((await call(handleSignUp, req("POST", "/x", { body: { email: newAddress(), password: PW }, site: "cross-site", origin: "https://evil.example" }))).status, 403);
  assert.equal((await call(handleSignUp, req("GET", "/x"))).status, 405);
  assert.equal(fake.outbox.length, 1, "none of the refused requests sent an e-mail");
});

test("sign-up for an address that already has an account gets exactly the same answer and sends nothing, so nobody learns which addresses are taken", async () => {
  const email = await account("taken");
  fake.clearOutbox();
  const r = await call(handleSignUp, req("POST", "/api/my/auth/signup", { body: { email, password: "another-password-1" } }));
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, confirm: true });
  assert.equal(fake.outbox.length, 0);
  assert.equal((await signIn(email, PW)).status, 200, "and the account's own password still works");
  assert.equal((await signIn(email, "another-password-1")).status, 401, "the stranger's does not");
});

test("a confirmation link is good only as what it is: pressed as a password link it is refused, and it still opens the account afterwards", async () => {
  const email = newAddress("link");
  await call(handleSignUp, req("POST", "/api/my/auth/signup", { body: { email, password: PW, next: "/my/analyses" } }));
  const m = fake.mail(email, "signup");
  const asRecovery = await call(handleAuthConfirm, req("POST", "/x", { form: { token_hash: m.tokenHash, type: "recovery", next: "/my" } }));
  assert.equal(asRecovery.headers.get("location"), `${PATHS.login}?error=expired`);
  assert.equal(asRecovery.headers.getSetCookie().length, 0);
  assert.ok(await fake.isUnconfirmed(email), "nothing was confirmed");
  const ok = await pressLink(email, "signup", new Jar(), "/my/analyses");
  assert.equal(ok.headers.get("location"), "/my/analyses");
});

test("pressing the confirmation link signs this device in (HttpOnly session cookie and the plain flag) and lands on next; a second press is 'expired'", async () => {
  const email = newAddress("press");
  await call(handleSignUp, req("POST", "/api/my/auth/signup", { body: { email, password: PW, next: "/my/analyses" } }));
  const jar = new Jar();
  const res = await pressLink(email, "signup", jar, "/my/analyses");
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "/my/analyses");
  assert.ok(jar.names.some((n) => n.startsWith("vm-my-auth")) && jar.names.includes("vm_my"), jar.names.join(","));
  const s = await body(await handleSession(req("GET", "/api/my/session", { jar }), deps()));
  assert.deepEqual([s.signedIn, s.email], [true, email]);
  assert.equal(await fake.isUnconfirmed(email), false);
  const again = await pressLink(email, "signup", new Jar());
  assert.equal(again.headers.get("location"), `${PATHS.login}?error=expired`);
});

// ---------------------------------------------------------------- signing in
test("sign-in: the right password signs in; a wrong password, an unknown address and an account with no password all get the same answer", async () => {
  const email = await account("in");
  const jar = new Jar();
  const ok = await signIn(email, PW, jar);
  assert.equal(ok.status, 200);
  assert.deepEqual(await body(ok), { ok: true, next: "/my/analyses" });
  assert.ok(jar.names.includes("vm_my"));
  const cookie = ok.headers.getSetCookie().find((c) => c.startsWith("vm-my-auth"));
  assert.match(cookie, /HttpOnly/i);
  const wrong = await signIn(email, PW + "x");
  const unknown = await signIn(newAddress("nobody"), PW);
  const empty = await signIn(email, "");
  // an account made by a code (or Google) has no password: the same answer again
  const codeOnly = newAddress("codeonly");
  await fake.db.query("insert into auth.users (email) values ($1)", [codeOnly]);
  const noPw = await signIn(codeOnly, PW);
  for (const r of [wrong, unknown, empty, noPw]) assert.deepEqual([r.status, await body(r), r.headers.getSetCookie().length], [401, { error: "invalid" }, 0]);
  assert.equal((await signIn("not-an-address", PW)).status, 400);
  assert.equal((await call(handlePasswordSignIn, req("POST", "/x", { body: { email, password: PW }, site: "cross-site", origin: "https://evil.example" }))).status, 403);
  // where the person goes afterwards is sanitized like every other way in
  const evil = await call(handlePasswordSignIn, req("POST", "/x", { body: { email, password: PW, next: "https://evil.example/my" } }));
  assert.equal((await body(evil)).next, "/my");
});

test("before the link is opened, the right password is told the address is not confirmed yet; a wrong one is told nothing more than 'invalid'", async () => {
  const email = newAddress("unconf");
  await call(handleSignUp, req("POST", "/api/my/auth/signup", { body: { email, password: PW } }));
  const right = await signIn(email, PW);
  assert.deepEqual([right.status, await body(right), right.headers.getSetCookie().length], [403, { error: "not_confirmed" }, 0]);
  const wrong = await signIn(email, "not-the-password");
  assert.deepEqual([wrong.status, await body(wrong)], [401, { error: "invalid" }]);
});

test("resend: the confirmation goes again only to an account still waiting for it; every address gets the same answer", async () => {
  const waiting = newAddress("wait");
  await call(handleSignUp, req("POST", "/api/my/auth/signup", { body: { email: waiting, password: PW } }));
  const done = await account("done");
  fake.clearOutbox();
  for (const email of [waiting, done, newAddress("nobody")]) {
    const r = await call(handleResend, req("POST", "/api/my/auth/resend", { body: { email } }));
    assert.deepEqual([r.status, await body(r)], [200, { ok: true }], email);
  }
  assert.deepEqual(fake.outbox.map((m) => [m.email, m.kind]), [[waiting, "signup"]]);
  assert.equal((await pressLink(waiting, "signup", new Jar())).status, 303);
  assert.equal((await signIn(waiting, PW)).status, 200);
});

// ---------------------------------------------------------------- a new password
test("forgot: always the same answer; only an account gets the link, which signs in only to choose a new password and always lands on /my/password", async () => {
  const email = await account("forgot");
  fake.clearOutbox();
  for (const e of [email, newAddress("nobody")]) {
    const r = await call(handleForgot, req("POST", "/api/my/auth/forgot", { body: { email: e } }));
    assert.deepEqual([r.status, await body(r)], [200, { ok: true }]);
  }
  assert.deepEqual(fake.outbox.map((m) => [m.email, m.kind, m.type]), [[email, "recovery", "recovery"]]);
  assert.match(fake.outbox[0].redirectTo, /\/my\/auth\/confirm\?next=%2Fmy%2Fpassword$/);
  // pressed as a sign-up link it does nothing
  const m = fake.mail(email, "recovery");
  const asSignup = await call(handleAuthConfirm, req("POST", "/x", { form: { token_hash: m.tokenHash, type: "signup", next: "/my" } }));
  assert.equal(asSignup.headers.get("location"), `${PATHS.login}?error=expired`);
  // pressed as itself, with any next, it lands on the new password page
  const jar = new Jar();
  const res = await call(handleAuthConfirm, req("POST", "/x", { form: { token_hash: m.tokenHash, type: "recovery", next: "/my/analyses" }, jar }), jar);
  assert.equal(res.headers.get("location"), "/my/password?reset=1");
  const set = await call(handlePasswordSet, req("POST", "/api/my/auth/password", { body: { password: "Un-nou-inceput-2027" }, jar }), jar);
  assert.deepEqual([set.status, await body(set)], [200, { ok: true }]);
  assert.equal((await signIn(email, PW)).status, 401, "the old password no longer works");
  assert.equal((await signIn(email, "Un-nou-inceput-2027")).status, 200, "the new one does");
  const same = await call(handlePasswordSet, req("POST", "/x", { body: { password: "Un-nou-inceput-2027" }, jar }), jar);
  assert.deepEqual([same.status, await body(same)], [400, { error: "same_password" }]);
});

test("a new password needs a session (401), a page of this site (403) and 8 characters (400)", async () => {
  const anon = await call(handlePasswordSet, req("POST", "/api/my/auth/password", { body: { password: "whatever-long" } }));
  assert.equal(anon.status, 401);
  const email = await account("set");
  const jar = new Jar();
  await signIn(email, PW, jar);
  assert.equal((await call(handlePasswordSet, req("POST", "/x", { body: { password: "whatever-long" }, jar, site: "cross-site", origin: "https://evil.example" }))).status, 403);
  const short = await call(handlePasswordSet, req("POST", "/x", { body: { password: "short" }, jar }), jar);
  assert.deepEqual([short.status, await body(short)], [400, { error: "bad_password" }]);
  assert.equal((await signIn(email, PW)).status, 200, "nothing changed");
});

test("/my/password is a page a sign-in may return to; nothing else new is", () => {
  assert.equal(safeMyNext("/my/password"), "/my/password");
  assert.equal(safeMyNext("/my/password/x"), "/my");
  assert.equal(safeMyNext("/my/password?reset=1"), "/my/password", "the query is dropped");
});

// ---------------------------------------------------------------- limits
test("each way in is rate limited per caller and per address, and passes on the project's own limit", async () => {
  const seen = [];
  const limitOn = (prefix) => deps({ limited: async (key) => { seen.push(key); return key.startsWith(prefix); } });
  const email = newAddress("rate");
  for (const [fn, prefix, b, want] of [
    [handlePasswordSignIn, "my:pw:ip:", { email, password: PW }, "rate"], [handlePasswordSignIn, "my:pw:mail:", { email, password: PW }, "rate"],
    [handleSignUp, "my:up:ip:", { email, password: PW }, "rate"], [handleSignUp, "my:up:mail:", { email, password: PW }, "rate"],
    [handleForgot, "my:forgot:ip:", { email }, "rate"], [handleResend, "my:resend:mail:", { email }, "rate"],
  ]) {
    const r = await call(fn, req("POST", "/x", { body: b }), null, limitOn(prefix));
    assert.deepEqual([r.status, (await body(r)).error], [429, want], prefix);
  }
  assert.ok(seen.every((k) => !k.includes(email)), "the limiter sees a digest of the address, never the address");
  // the project's own e-mail limit (Supabase answers 429): said as "wait a minute", not as a failure
  const slow = await startFakeSupabase({ cooldownMs: 60_000 });
  try {
    const d = deps({ env: { ...env, CONSUMER_SUPABASE_URL: slow.url, CONSUMER_SUPABASE_ANON_KEY: slow.anonKey } });
    const e = newAddress("slow");
    assert.equal((await call(handleSignUp, req("POST", "/x", { body: { email: e, password: PW } }), null, d)).status, 200);
    const again = await call(handleResend, req("POST", "/x", { body: { email: e } }), null, d);
    assert.deepEqual([again.status, (await body(again)).error], [429, "rate_email"]);
  } finally { await slow.close(); }
});

// ---------------------------------------------------------------- the other setting
test("with 'Confirm email' off on the project, a new account opens at once and this device is signed in; a taken address is then said to be taken", async () => {
  const open = await startFakeSupabase({ confirmEmail: false });
  try {
    const d = deps({ env: { ...env, CONSUMER_SUPABASE_URL: open.url, CONSUMER_SUPABASE_ANON_KEY: open.anonKey } });
    const email = newAddress("open");
    const jar = new Jar();
    const r = await call(handleSignUp, req("POST", "/x", { body: { email, password: PW, next: "/my/settings" }, jar }), jar, d);
    assert.deepEqual([r.status, await body(r)], [200, { ok: true, signedIn: true, next: "/my/settings" }]);
    assert.ok(jar.names.includes("vm_my"));
    assert.equal(open.outbox.length, 0, "no e-mail");
    const s = await body(await handleSession(req("GET", "/x", { jar }), d));
    assert.equal(s.signedIn, true);
    const taken = await call(handleSignUp, req("POST", "/x", { body: { email, password: PW } }), null, d);
    assert.deepEqual([taken.status, await body(taken)], [409, { error: "exists" }]);
  } finally { await open.close(); }
});

test("with no consumer project every way in answers 'unavailable' and nothing is attempted", async () => {
  const off = deps({ env: {} });
  for (const fn of [handleSignUp, handlePasswordSignIn, handleResend, handleForgot, handlePasswordSet]) {
    const r = await fn(req("POST", "/x", { body: { email: "a@example.test", password: PW } }), off);
    assert.deepEqual([r.status, await body(r)], [503, { error: "unavailable" }], fn.name);
  }
});

test("nothing was logged: no address, password, token or error text reached the console while all of the above ran", () => {
  assert.deepEqual(logged, []);
});
