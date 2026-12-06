// lib/my/core.test.js: the small pure modules of My VoltMira: where it lives and where a sign-in may return to, its language, its cookies,
// what is accepted from a person, and the signature on an analysis.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PATHS, safeMyNext, cleanId, isMyPath, isMyApi, isMyPublicPath, propertyPath, analysisPath } from "./paths.js";
import { pickMyLang } from "./lang.js";
import { myStatus, testInboxUrl } from "./env.js";
import { parseCookies, serializeCookie, hardened, clearingCookies, hasSessionCookie, flagCookie, sessionCookieOptions, SESSION_COOKIE, FLAG_COOKIE } from "./cookies.js";
import { cleanEmail, cleanCode, cleanProperty, cleanText, cleanTitle, cleanPage, toNumber } from "./validate.js";
import { attest, verifyAttestation, canonical, signingSecret, MAX_AGE_MS } from "./attest.js";

const ID = "3f2b8c1e-5a4d-4e6f-9b7a-0c1d2e3f4a5b";

// ---------------------------------------------------------------- paths and redirects
test("the workspace lives under /my, apart from the installer app's /login, /dashboard and /settings", () => {
  for (const p of Object.values(PATHS)) assert.ok(isMyPath(p), p);
  assert.ok(!isMyPath("/dashboard") && !isMyPath("/login") && !isMyPath("/settings") && !isMyPath("/myth") && !isMyPath("/mystery/x"));
  assert.ok(isMyApi("/api/my/session") && !isMyApi("/api/estimate"));
  assert.ok(isMyPublicPath("/my/login") && isMyPublicPath("/my/auth/confirm") && !isMyPublicPath("/my") && !isMyPublicPath("/my/properties"));
  assert.equal(propertyPath(ID), `/my/properties/${ID}`);
  assert.equal(analysisPath(ID), `/my/analyses/${ID}`);
});

test("after signing in a person may return only to a My VoltMira page, never off-site, never an API, never the login page", () => {
  const ok = ["/my", "/my/properties", "/my/properties/new", `/my/properties/${ID}`, `/my/properties/${ID}/edit`, "/my/analyses", `/my/analyses/${ID}`, "/my/reports", "/my/settings"];
  for (const p of ok) assert.equal(safeMyNext(p, "/x"), p, p);
  assert.equal(safeMyNext(`/my/analyses/${ID.toUpperCase()}`, "/x"), `/my/analyses/${ID.toUpperCase()}`, "case does not matter for the id");
  // a query or fragment is dropped, not trusted
  assert.equal(safeMyNext("/my/properties?x=1#y", "/x"), "/my/properties");
  const evil = [
    "https://evil.example/my", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "data:text/html,x", "/my/../dashboard", "/my/%2e%2e/dashboard",
    "/dashboard", "/login", "/my/login", "/my/auth/confirm", "/api/my/session", "/my/unknown", "/my/properties/not-a-uuid", `/my/properties/${ID}/delete`,
    "/my//properties", "/my/properties/", "", null, undefined, 42, {}, "my/properties", " /my", "/my\n", "/my\r\nSet-Cookie: x=1",
  ];
  for (const p of evil) assert.equal(safeMyNext(p, "/fallback"), "/fallback", String(p));
  assert.equal(safeMyNext("/dashboard"), "/my", "the default is the dashboard");
});

test("an id from a URL or body must be a UUID, and comes back in lower case", () => {
  assert.equal(cleanId(ID), ID);
  assert.equal(cleanId(ID.toUpperCase()), ID);
  for (const bad of ["", "1", ID + "x", "../" + ID, `${ID}; drop table`, null, undefined, 7, {}, [ID]]) assert.equal(cleanId(bad), null);
});

// ---------------------------------------------------------------- language
test("the language: the person's choice first, then the shared cookie, then the browser, then Romanian; Ukrainian visitors get English", () => {
  assert.equal(pickMyLang({}), "ro");
  assert.equal(pickMyLang({ acceptLanguage: "en-GB,en;q=0.9,ro;q=0.5" }), "en");
  assert.equal(pickMyLang({ acceptLanguage: "ru-RU,ru;q=0.9" }), "ru");
  assert.equal(pickMyLang({ acceptLanguage: "de,fr" }), "ro");
  assert.equal(pickMyLang({ cookie: "ru", acceptLanguage: "en" }), "ru");
  assert.equal(pickMyLang({ profile: "en", cookie: "ru" }), "en");
  assert.equal(pickMyLang({ param: "ru", profile: "en", cookie: "ro" }), "ru");
  assert.equal(pickMyLang({ cookie: "uk" }), "en");
  assert.equal(pickMyLang({ acceptLanguage: "uk-UA,uk;q=0.9" }), "en");
  assert.equal(pickMyLang({ param: "xx", cookie: "yy" }), "ro", "an unknown code is ignored");
});

// ---------------------------------------------------------------- environment
test("My VoltMira is available only when the consumer project is configured and is not the live one", () => {
  assert.deepEqual(myStatus({}), { available: false, reason: "not_configured" });
  const staging = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k" };
  assert.deepEqual(myStatus(staging), { available: true, ref: "abcdefghij0123456789" });
  assert.equal(myStatus({ ...staging, CONSUMER_SUPABASE_URL: "https://grtxhoyelfvwnghvlibe.supabase.co" }).available, false);
  assert.equal(myStatus({ ...staging, CONSUMER_SUPABASE_URL: "https://grtxhoyelfvwnghvlibe.supabase.co" }).reason, "is_production");
  assert.equal(myStatus({ NEXT_PUBLIC_SUPABASE_URL: "https://grtxhoyelfvwnghvlibe.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "live" }).available, false, "the live keys alone are never enough");
});

test("the test-inbox notice exists only for a consumer project on this machine and an inbox on this machine, so no real project or deployment ever shows it", () => {
  const local = { CONSUMER_SUPABASE_URL: "http://127.0.0.1:54399", CONSUMER_SUPABASE_ANON_KEY: "k", MY_TEST_INBOX_URL: "http://127.0.0.1:54399/inbox" };
  assert.equal(testInboxUrl(local), "http://127.0.0.1:54399/inbox");
  assert.equal(testInboxUrl({ ...local, MY_TEST_INBOX_URL: "http://localhost:54399/inbox/" }), "http://localhost:54399/inbox", "a trailing slash is dropped");
  assert.equal(testInboxUrl({ ...local, MY_TEST_INBOX_URL: "http://127.0.0.1:54399/inbox?x=1#y" }), "http://127.0.0.1:54399/inbox", "no query or fragment is carried");
  // nothing set, or the project is a real one: never shown, whatever the inbox variable says
  assert.equal(testInboxUrl({}), null);
  assert.equal(testInboxUrl({ ...local, MY_TEST_INBOX_URL: undefined }), null);
  const real = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", MY_TEST_INBOX_URL: "http://127.0.0.1:54399/inbox" };
  assert.equal(testInboxUrl(real), null, "a real project never shows it");
  assert.equal(testInboxUrl({ ...local, CONSUMER_SUPABASE_ANON_KEY: "" }), null, "an unusable project never shows it");
  // the inbox itself must be on this machine and a plain web address
  for (const bad of ["https://evil.example/inbox", "http://127.0.0.1.evil.example/inbox", "javascript:alert(1)", "data:text/html,x", "ftp://127.0.0.1/inbox", "http://user:pw@127.0.0.1/inbox", "not a url", "", "//127.0.0.1/inbox"]) {
    assert.equal(testInboxUrl({ ...local, MY_TEST_INBOX_URL: bad }), null, bad);
  }
});

// ---------------------------------------------------------------- cookies
test("cookies are parsed from a header and written with the flags this site requires", () => {
  assert.deepEqual(parseCookies("a=1; vm-my-auth.0=base64-abc; b=%E2%9C%93; bad; =x; c=\"q\""), [
    { name: "a", value: "1" }, { name: "vm-my-auth.0", value: "base64-abc" }, { name: "b", value: "✓" }, { name: "c", value: "q" },
  ]);
  assert.deepEqual(parseCookies(""), []);
  assert.deepEqual(parseCookies(null), []);
  const s = serializeCookie("vm-my-auth", "v a", { ...sessionCookieOptions({ NODE_ENV: "production" }) });
  assert.match(s, /^vm-my-auth=v%20a; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
  assert.ok(!/Secure/.test(serializeCookie("a", "1", sessionCookieOptions({ NODE_ENV: "development" }))), "plain http in development");
  assert.throws(() => serializeCookie("bad name", "1"), /bad_cookie_name/);
  assert.throws(() => serializeCookie("a;b", "1"), /bad_cookie_name/);
  assert.match(serializeCookie("a", "x;y\r\nSet-Cookie: z=1"), /^a=x%3By%0D%0ASet-Cookie%3A%20z%3D1;/, "a value can never smuggle a header");
});

test("whatever a library asks for, the session cookie stays HttpOnly, Lax, site-wide and Secure in production", () => {
  const h = hardened({ httpOnly: false, sameSite: "none", path: "/x", maxAge: 5 }, { NODE_ENV: "production" });
  assert.deepEqual([h.httpOnly, h.sameSite, h.path, h.secure, h.maxAge], [true, "lax", "/", true, 5]);
  assert.equal(hardened({}, { NODE_ENV: "development" }).secure, false);
});

test("signing out clears the session and each chunk of it, and the flag; the flag is a plain marker and not a credential", () => {
  const jar = parseCookies(`${SESSION_COOKIE}.0=a; ${SESSION_COOKIE}.1=b; ${SESSION_COOKIE}=c; sb-grtxhoyelfvwnghvlibe-auth-token=live; voltmira_lang=ro`);
  assert.equal(hasSessionCookie(jar), true);
  assert.equal(hasSessionCookie(parseCookies("voltmira_lang=ro")), false);
  const out = clearingCookies(jar, { NODE_ENV: "production" });
  assert.deepEqual(out.map((c) => c.name).sort(), [FLAG_COOKIE, SESSION_COOKIE, `${SESSION_COOKIE}.0`, `${SESSION_COOKIE}.1`].sort());
  for (const c of out) assert.deepEqual([c.value, c.options.maxAge], ["", 0]);
  assert.ok(!out.some((c) => c.name.startsWith("sb-")), "the installer app's session is never touched");
  const f = flagCookie({ NODE_ENV: "production" });
  assert.deepEqual([f.name, f.value, f.options.httpOnly], [FLAG_COOKIE, "1", undefined]);
});

// ---------------------------------------------------------------- what a person types
test("an e-mail address is one plain address; anything that could carry a second recipient or a header is refused", () => {
  assert.equal(cleanEmail("  Ana.Popescu@Example.MD "), "ana.popescu@example.md");
  assert.equal(cleanEmail("a+tag@sub.example.com"), "a+tag@sub.example.com");
  for (const bad of ["", "no-at.example", "a@b", "a@b.c", "a b@example.com", "a@example.com, b@example.com", "a@example.com;b@example.com", "<a@example.com>", "a@example.com\r\nBcc: x@y.zz",
    "a@\u2028example.com", "a@@example.com", `${"x".repeat(250)}@example.com`, null, undefined, 5, {}]) assert.equal(cleanEmail(bad), null, String(bad));
});

test("the code from the e-mail is 6 to 10 digits; spaces and dashes the person typed are ignored", () => {
  assert.equal(cleanCode("123456"), "123456");
  assert.equal(cleanCode(" 123 456 "), "123456");
  assert.equal(cleanCode("123-456"), "123456");
  assert.equal(cleanCode(12345678), "12345678");
  for (const bad of ["12345", "12345678901", "12a456", "", "١٢٣٤٥٦", null, undefined, {}, ["123456"]]) assert.equal(cleanCode(bad), null, String(bad));
});

test("numbers from a form: plain, with a decimal comma, with thousands separators; anything else is not a number", () => {
  assert.equal(toNumber("4200"), 4200);
  assert.equal(toNumber("4 200,5"), 4200.5);
  assert.equal(toNumber("4,200"), 4200);
  assert.equal(toNumber("4,200.5"), 4200.5);
  assert.equal(toNumber("4200.5"), 4200.5);
  assert.equal(toNumber(7), 7);
  for (const bad of ["", "abc", "1e3", "0x10", "12 abc", "--3", "1,2,3", null, undefined, NaN, Infinity, {}, []]) assert.equal(toNumber(bad), null, String(bad));
});

test("free text loses control characters and runs of spaces, and has a length limit", () => {
  assert.equal(cleanText("  Casa\tmea \n de   vara\u0000 ", 80), "Casa mea de vara");
  assert.equal(cleanText("x".repeat(81), 80), null);
  assert.equal(cleanText(5, 80), null);
});

test("a property is cleaned into the row the database takes; each problem is named by its field", () => {
  const r = cleanProperty({ name: "  Casa mea ", category: "residential", location: "Chișinău, str. Exemplu 1", annualKwh: "4 200,5", roofAngle: "35", roofAspect: "0", operator: "premier", daytimeUse: "mixed", solarKwp: "6", batteryKwh: "10", evCharger: "on", heatPump: false, extra: "ignored" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.row, {
    name: "Casa mea", category: "residential", location_text: "Chișinău, str. Exemplu 1", annual_kwh: 4200.5, consumption_source: "user_entered",
    characteristics: { roofAngle: 35, roofAspect: 0, operator: "premier", daytimeUse: "mixed" }, equipment: { solarKwp: 6, batteryKwh: 10, evCharger: true },
  });
  const minimal = cleanProperty({ name: "Ferma", category: "farm" });
  assert.deepEqual(minimal.row, { name: "Ferma", category: "farm", location_text: null, annual_kwh: null, consumption_source: null, characteristics: {}, equipment: {} });
  assert.deepEqual(cleanProperty({ category: "castle", annualKwh: "-3", roofAngle: 120, operator: "x" }).errors, { name: "required", category: "invalid", annualKwh: "out_of_range", roofAngle: "out_of_range", operator: "invalid" });
  assert.deepEqual(cleanProperty({ name: "x".repeat(90), category: "farm", location: "y".repeat(300), annualKwh: "many" }).errors, { name: "too_long", location: "too_long", annualKwh: "invalid" });
  assert.equal(cleanProperty(null).ok, false);
  assert.equal(cleanProperty([]).ok, false);
  // provenance: only the three known sources, "user_entered" otherwise; no kWh means no provenance
  assert.equal(cleanProperty({ name: "a", category: "farm", annualKwh: 100, consumptionSource: "from_bills" }).row.consumption_source, "from_bills");
  assert.equal(cleanProperty({ name: "a", category: "farm", annualKwh: 100, consumptionSource: "made_up" }).row.consumption_source, "user_entered");
  assert.equal(cleanProperty({ name: "a", category: "farm", consumptionSource: "from_bills" }).row.consumption_source, null);
  // an owner is not a property field at all
  assert.ok(!("owner_id" in cleanProperty({ name: "a", category: "farm", owner_id: "someone", ownerId: "someone" }).row));
});

test("an analysis title is 1 to 120 characters or empty; the page number is a small positive integer", () => {
  assert.deepEqual(cleanTitle("  Oferta Solar X "), { ok: true, value: "Oferta Solar X" });
  assert.deepEqual(cleanTitle(""), { ok: true, value: null });
  assert.deepEqual(cleanTitle(null), { ok: true, value: null });
  assert.equal(cleanTitle("t".repeat(121)).ok, false);
  assert.equal(cleanTitle(42).ok, false);
  assert.deepEqual(cleanPage("3", 12), { page: 3, size: 12, from: 24, to: 35 });
  for (const bad of [undefined, "0", "-1", "abc", "2.5", "100000", null]) assert.equal(cleanPage(bad).page, 1, String(bad));
});

// ---------------------------------------------------------------- the signature on an analysis
const SECRET = "s".repeat(40);
const sample = () => ({ kind: "verify", inputs: { site: { address: "Bd. Stefan cel Mare 1" }, use: { kwhYear: 7000 } }, result: { assessment: { records: [{ id: "a", outcome: "ok" }], tally: { ok: 1 } }, notices: { sun: "ok" } }, method: { econ: "2026-11-05.1", assess: 1 } });

test("canonical JSON is the same however an object was built; it refuses what JSON cannot carry", () => {
  assert.equal(canonical({ b: 1, a: [2, { d: 1, c: null }], u: undefined }), '{"a":[2,{"c":null,"d":1}],"b":1}');
  assert.equal(canonical({ a: 1, b: 2 }), canonical({ b: 2, a: 1 }));
  assert.throws(() => canonical({ a: NaN }), /not_finite/);
  assert.throws(() => canonical({ a: () => 1 }), /not_json/);
  let deep = {}; const root = deep;
  for (let i = 0; i < 80; i++) { deep.n = {}; deep = deep.n; }
  assert.throws(() => canonical(root), /too_deep/);
});

test("a signed analysis verifies, and carries its inputs and the version of the method", () => {
  const s = sample();
  const env = attest(s, { secret: SECRET, now: 1_800_000_000_000 });
  assert.deepEqual([env.v, env.kind, env.iat, env.method, env.inputs], [1, "verify", 1_800_000_000, s.method, s.inputs]);
  assert.match(env.sig, /^[A-Za-z0-9_-]{43}$/);
  const v = verifyAttestation({ attest: env, result: s.result }, { secret: SECRET, now: 1_800_000_060_000 });
  assert.equal(v.ok, true);
  assert.match(v.id, /^[0-9a-f]{64}$/);
  assert.deepEqual([v.kind, v.method, v.inputs], ["verify", s.method, s.inputs]);
  // the same result signed twice at different times is two different attestations; the same one is stable
  assert.equal(verifyAttestation({ attest: env, result: s.result }, { secret: SECRET, now: 1_800_000_070_000 }).id, v.id);
});

test("a result that was changed, or whose inputs, kind, time or method were changed, is refused", () => {
  const s = sample();
  const env = attest(s, { secret: SECRET, now: 1_800_000_000_000 });
  const now = 1_800_000_100_000;
  const check = (e, r) => verifyAttestation({ attest: e, result: r }, { secret: SECRET, now });
  const changed = JSON.parse(JSON.stringify(s.result)); changed.assessment.tally.ok = 99;
  assert.equal(check(env, changed).reason, "bad_signature", "a verdict edited");
  assert.equal(check({ ...env, inputs: { ...env.inputs, use: { kwhYear: 1 } } }, s.result).reason, "bad_signature", "inputs edited");
  assert.equal(check({ ...env, kind: "discover" }, s.result).reason, "bad_signature", "kind edited");
  assert.equal(check({ ...env, iat: env.iat + 5 }, s.result).reason, "bad_signature", "time edited");
  assert.equal(check({ ...env, method: { ...env.method, econ: "x" } }, s.result).reason, "bad_signature", "method edited");
  assert.equal(check({ ...env, sig: env.sig.slice(0, -1) + (env.sig.endsWith("A") ? "B" : "A") }, s.result).reason, "bad_signature");
  assert.equal(verifyAttestation({ attest: env, result: s.result }, { secret: "t".repeat(40), now }).reason, "bad_signature", "signed with another secret");
  // key order and white space are irrelevant; an added key is not
  const reordered = { notices: { sun: "ok" }, assessment: { tally: { ok: 1 }, records: [{ outcome: "ok", id: "a" }] } };
  assert.equal(check(env, reordered).ok, true);
  assert.equal(check(env, { ...s.result, extra: 1 }).reason, "bad_signature");
});

test("an analysis signature expires after a day, is not accepted from the future, and needs the right shape and a secret", () => {
  const s = sample();
  const env = attest(s, { secret: SECRET, now: 1_800_000_000_000 });
  const at = (ms) => verifyAttestation({ attest: env, result: s.result }, { secret: SECRET, now: 1_800_000_000_000 + ms });
  assert.equal(at(MAX_AGE_MS - 1000).ok, true);
  assert.equal(at(MAX_AGE_MS + 1000).reason, "expired");
  assert.equal(at(-60_000).ok, true, "a little clock skew is fine");
  assert.equal(at(-3_600_000).reason, "future");
  for (const bad of [null, undefined, {}, { ...env, v: 2 }, { ...env, kind: "invoice" }, { ...env, iat: "1" }, { ...env, method: [] }, { ...env, inputs: null }, { ...env, sig: "short" }, { ...env, sig: 5 }]) {
    assert.equal(verifyAttestation({ attest: bad, result: s.result }, { secret: SECRET, now: 1_800_000_000_000 }).reason, "bad_format", JSON.stringify(bad)?.slice(0, 40));
  }
  assert.equal(verifyAttestation({ attest: env, result: null }, { secret: SECRET, now: 1_800_000_000_000 }).reason, "bad_format");
  assert.equal(verifyAttestation({ attest: env, result: [] }, { secret: SECRET, now: 1_800_000_000_000 }).reason, "bad_format");
  assert.equal(verifyAttestation({ attest: env, result: s.result }, { secret: null }).reason, "unavailable");
  assert.equal(attest(s, { secret: null }), null, "no secret, no signature");
  assert.equal(attest({ ...s, kind: "invoice" }, { secret: SECRET }), null);
  assert.equal(verifyAttestation({ attest: { ...env, result: 1 }, result: { circular: 1 } }, { secret: SECRET, now: 1_800_000_000_000 }).reason, "bad_signature");
});

test("the signing secret: from the environment when long enough; a random one per process in development; none in production without it", () => {
  assert.equal(signingSecret({ ANALYSIS_SIGNING_SECRET: SECRET, NODE_ENV: "production" }), SECRET);
  assert.equal(signingSecret({ ANALYSIS_SIGNING_SECRET: "short", NODE_ENV: "production" }), null);
  assert.equal(signingSecret({ NODE_ENV: "production" }), null, "production without a secret signs nothing, so saving is not offered");
  const dev = signingSecret({ NODE_ENV: "development" });
  assert.match(dev, /^[0-9a-f]{64}$/);
  assert.equal(signingSecret({ NODE_ENV: "development" }), dev, "stable within one process");
  assert.equal(signingSecret({ ANALYSIS_SIGNING_SECRET: "short", NODE_ENV: "development" }), dev);
});
