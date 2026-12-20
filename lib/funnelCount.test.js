// The anonymous daily totals (lib/funnelCount.js, docs/verify/funnel-counts.md): locked until the privacy page says so, only a day, a
// counter and a language in the key, never in the way of an answer, and counted by the four routes only after a success.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { COUNTERS, COUNT_DAYS, PRIVACY_COVERS_COUNTS, countingOn, countKey, countLang, countDay, countStep } from "./funnelCount.js";
import { handleOfferAssess } from "./assessRoute.js";
import { handleOfferRead } from "./offerRoute.js";
import { handleOfferReport } from "./offerReportRoute.js";
import { rawGoodOffer, goodOffer, SUN, SITE, USE } from "./assessFixtures.testutil.js";
import { assessOffer } from "./assessOffer.js";
import { attestVerify } from "./my/attestRoutes.js";
import { OFFER_SCHEMA } from "./offerReader.js";
import { toWire } from "./wireSchema.js";
import { MOCK_TEXT, MOCK_RAW } from "./offerMock.js";

const src = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const UP = { UPSTASH_REDIS_REST_URL: "https://example-db.upstash.io", UPSTASH_REDIS_REST_TOKEN: "token-not-real" };
const ALL = { FUNNEL_COUNT: "on", ...UP };
const NOON = Date.UTC(2026, 11, 15, 12, 0, 0);

// a fetch that answers like Upstash and remembers what it was asked
function fakeUpstash({ fail = null } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (fail === "throw") throw new Error("network");
    if (fail === "status") return { ok: false, json: async () => ({ error: "x" }) };
    return { ok: true, json: async () => (url.includes("/incr/") ? { result: 3 } : { result: "OK" }) };
  };
  return { calls, fetchImpl };
}

test("the privacy lock: PRIVACY_COVERS_COUNTS is true exactly when the privacy page carries the paragraph about the totals", () => {
  const page = src("../app/(legal)/privacy/page.jsx");
  const says = /totals per day and per language/i.test(page);
  assert.equal(PRIVACY_COVERS_COUNTS, says,
    says ? "the privacy page describes the totals: set PRIVACY_COVERS_COUNTS to true in the same change"
      : "PRIVACY_COVERS_COUNTS is true but the privacy page does not describe the totals: counting would run without telling anyone");
});

test("counting is off unless the switch, the privacy page and Upstash all allow it", () => {
  assert.equal(countingOn({}), false, "nothing set");
  assert.equal(countingOn({ FUNNEL_COUNT: "on" }, { privacy: true }), false, "no Upstash: never a database instead");
  assert.equal(countingOn({ ...UP }, { privacy: true }), false, "no switch");
  assert.equal(countingOn({ ...ALL, FUNNEL_COUNT: "yes" }, { privacy: true }), false, "only the exact word on");
  assert.equal(countingOn(ALL, { privacy: false }), false, "the privacy page does not say so yet");
  assert.equal(countingOn(ALL), PRIVACY_COVERS_COUNTS, "by default, exactly what the privacy page says");
  assert.equal(countingOn(ALL, { privacy: true }), true);
});

test("a key holds a day, a counter and a language, nothing else", () => {
  assert.equal(countKey("check_done", "ro", "2026-12-15"), "vm:count:v1:2026-12-15:check_done:ro");
  assert.equal(countKey("saved", "any", "2026-12-15"), "vm:count:v1:2026-12-15:saved:any");
  assert.equal(countKey("read_ok", "uk", "2026-12-15"), "vm:count:v1:2026-12-15:read_ok:any", "an unknown language is filed under any");
  assert.equal(countKey("report_done", undefined, "2026-12-15"), "vm:count:v1:2026-12-15:report_done:any");
  assert.throws(() => countKey("opened_page", "ro", "2026-12-15"), /unknown counter/);
  assert.throws(() => countKey("check_done", "ro", "2026-12-15T10:00"), /bad day/, "no time finer than the day");
  assert.throws(() => countKey("check_done", "ro", "1.2.3.4"), /bad day/);
  assert.equal(countDay(NOON), "2026-12-15");
  assert.equal(countDay(Date.UTC(2026, 11, 15, 23, 59)), "2026-12-15", "the day is UTC");
  assert.deepEqual([countLang("ro"), countLang("ru"), countLang("en"), countLang(""), countLang(null)], ["ro", "ru", "en", "any", "any"]);
  assert.deepEqual([...COUNTERS], ["read_ok", "read_fail", "check_done", "report_done", "saved"]);
});

test("a count is two calls to Upstash: the key with its 400-day expiry, then one more; nothing but the key is sent", async () => {
  const u = fakeUpstash();
  const ok = await countStep("check_done", "ru", { env: ALL, fetchImpl: u.fetchImpl, now: NOON, privacy: true });
  assert.equal(ok, true);
  assert.equal(u.calls.length, 2);
  const key = encodeURIComponent("vm:count:v1:2026-12-15:check_done:ru");
  assert.equal(u.calls[0].url, `https://example-db.upstash.io/set/${key}/0/EX/${COUNT_DAYS * 86_400}/NX`);
  assert.equal(u.calls[1].url, `https://example-db.upstash.io/incr/${key}`);
  for (const c of u.calls) {
    assert.equal(c.init.method, undefined, "a plain GET with no body");
    assert.equal(c.init.body, undefined);
    assert.deepEqual(Object.keys(c.init.headers), ["Authorization"]);
    assert.ok(c.init.signal, "with a time limit");
  }
  assert.equal(COUNT_DAYS, 400);
});

test("a count never gets in the way: locked, failing or slow, it resolves false and never throws", async () => {
  const locked = fakeUpstash();
  assert.equal(await countStep("check_done", "ro", { env: ALL, fetchImpl: locked.fetchImpl, now: NOON }), PRIVACY_COVERS_COUNTS);
  if (!PRIVACY_COVERS_COUNTS) assert.equal(locked.calls.length, 0, "with the privacy lock closed, Upstash is not even called");
  const off = fakeUpstash();
  assert.equal(await countStep("check_done", "ro", { env: UP, fetchImpl: off.fetchImpl, privacy: true }), false);
  assert.equal(off.calls.length, 0, "switch off: no call");
  assert.equal(await countStep("check_done", "ro", { env: ALL, fetchImpl: fakeUpstash({ fail: "throw" }).fetchImpl, privacy: true }), false);
  assert.equal(await countStep("check_done", "ro", { env: ALL, fetchImpl: fakeUpstash({ fail: "status" }).fetchImpl, privacy: true }), false);
  assert.equal(await countStep("no_such_step", "ro", { env: ALL, fetchImpl: fakeUpstash().fetchImpl, privacy: true }), false);
  const hang = () => new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 30));
  assert.equal(await countStep("check_done", "ro", { env: ALL, fetchImpl: hang, privacy: true, timeoutMs: 10 }), false);
});

test("the counting code touches no database, no file and no address of anyone", () => {
  const code = noComments(src("./funnelCount.js"));
  assert.equal(/supabase|node:fs|writeFile|localStorage|cookie/i.test(code), false);
  assert.equal(/\bip\b|x-forwarded-for|user-agent|headers\.get/i.test(code), false, "nothing about the visitor");
});

// ---------------------------------------------------------------- the check
const sunAnswer = { g: { lat: 47.01, lon: 28.86, display: "Chisinau", kind: "house" }, ori: { angle: 35, aspect: 0, given: true }, precision: "house", yieldPerKwp: SUN.yieldPerKwp, monthlyShape: SUN.monthlyShape, variability: null, losses: { system: 14 } };
const assessDeps = (over = {}) => ({
  env: {}, ip: "1.2.3.4", limited: async () => false, today: "2026-11-05",
  sunFor: async () => sunAnswer,
  climateFor: async () => ({ tMinC: -24, tMaxC: 38, period: "2001-2020", db: "NASA POWER (MERRA-2)" }),
  clippingFor: async () => ({ ratios: [0.6, 0.8, 1], lostPct: [8, 2, 0] }),
  ...over,
});
const assessBody = (o = {}) => ({ offer: rawGoodOffer(), site: { market: "MD", operator: "premier", address: "Str. Test 1" }, use: { kwhYear: 7000 }, ...o });
const assessPost = (b) => new Request("http://x/api/offer-assess", { method: "POST", headers: { "content-type": "application/json" }, body: typeof b === "string" ? b : JSON.stringify(b) });

test("the check tells the route once, after a result, with the page language only; never on a refusal", async () => {
  const told = [];
  const onDone = (o) => told.push(o);
  const res = await handleOfferAssess(assessPost(assessBody({ lang: "ru" })), assessDeps({ onDone }));
  assert.equal(res.status, 200);
  assert.deepEqual(told, [{ lang: "ru" }], "exactly the language, nothing from the offer or the address");

  told.length = 0;
  await handleOfferAssess(assessPost(assessBody()), assessDeps({ onDone }));
  await handleOfferAssess(assessPost(assessBody({ lang: "<script>" })), assessDeps({ onDone }));
  assert.deepEqual(told, [{ lang: "any" }, { lang: "any" }], "no language or an unknown one: any");

  told.length = 0;
  const refused = [
    await handleOfferAssess(assessPost(assessBody({ lang: "ro" })), assessDeps({ onDone, limited: async () => true })),
    await handleOfferAssess(assessPost("{not json"), assessDeps({ onDone })),
    await handleOfferAssess(assessPost(assessBody({ lang: "ro" })), assessDeps({ onDone, env: { OFFER_ASSESS: "off" } })),
  ];
  assert.deepEqual(refused.map((r) => r.status >= 400), [true, true, true]);
  assert.deepEqual(told, [], "a refusal is not counted");
});

test("a count that throws cannot change the check's answer", async () => {
  const res = await handleOfferAssess(assessPost(assessBody({ lang: "ro" })), assessDeps({ onDone: () => { throw new Error("count failed"); } }));
  assert.equal(res.status, 200);
  const j = JSON.parse(await res.text());
  assert.equal(j.ok, true);
  assert.ok(j.assessment);
});

test("the language changes nothing in the check: same assessment and same fingerprint with or without it", async () => {
  const a = JSON.parse(await (await handleOfferAssess(assessPost(assessBody()), assessDeps({ now: () => new Date(NOON) }))).text());
  const b = JSON.parse(await (await handleOfferAssess(assessPost(assessBody({ lang: "ru" })), assessDeps({ now: () => new Date(NOON) }))).text());
  assert.deepEqual(b.assessment, a.assessment);
});

// ---------------------------------------------------------------- reading an offer
const ON = { OFFER_READ: "on", ANTHROPIC_API_KEY: "test-key-not-real" };
const readPost = (b, url = "http://localhost/api/offer-read") => new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const readBody = (over = {}) => ({ consent: true, source: "pdf", lang: "ro", fileName: "oferta.pdf", pages: [{ n: 1, label: "", text: MOCK_TEXT }], ...over });
const goodClient = { messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(toWire(OFFER_SCHEMA, MOCK_RAW)) }] }) } };
const brokenClient = { messages: { create: async () => { throw Object.assign(new Error("overloaded"), { status: 529 }); } } };

test("a real reading tells the route once, whether it worked, with the language only; the preview, datasheets and refusals are not counted", async () => {
  const told = [];
  const onRead = (o) => told.push(o);
  const base = { env: ON, ip: "1.2.3.4", limited: async () => false, onRead };
  const ok = await handleOfferRead(readPost(readBody({ lang: "ru" })), { ...base, client: goodClient });
  assert.equal(ok.status, 200);
  const failed = await handleOfferRead(readPost(readBody({ lang: "ro" })), { ...base, client: brokenClient });
  assert.ok(failed.status >= 400, "the model did not answer: the reading failed");
  assert.deepEqual(told, [{ ok: true, lang: "ru" }, { ok: false, lang: "ro" }]);

  told.length = 0;
  await handleOfferRead(readPost(readBody({ consent: false })), { ...base, client: goodClient });
  await handleOfferRead(readPost(readBody()), { ...base, client: goodClient, limited: async () => true });
  await handleOfferRead(readPost(readBody()), { ...base, env: { OFFER_READ: "mock" }, client: null });
  await handleOfferRead(readPost(readBody({ models: ["X"] }), "http://localhost/api/offer-read?role=datasheet"), { ...base, client: goodClient });
  assert.deepEqual(told, [], "a refusal, the preview and a datasheet are not counted");

  const thrown = await handleOfferRead(readPost(readBody()), { ...base, client: goodClient, onRead: () => { throw new Error("count failed"); } });
  assert.equal(thrown.status, 200, "a count that throws cannot change the reading");
});

// ---------------------------------------------------------------- the report
const SECRET = "test-secret-that-is-long-enough-for-signing-0123456789";
const RENV = { REPORT_PDF: "on", ANALYSIS_SIGNING_SECRET: SECRET, CONSUMER_SUPABASE_URL: "http://127.0.0.1:54399", CONSUMER_SUPABASE_ANON_KEY: "anon-test-key", NODE_ENV: "test" };
const reportPost = (b) => new Request("http://localhost/api/offer-report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
function signed() {
  const offer = goodOffer();
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-03" }).assessment;
  const result = { assessment: a, notices: { sun: "ok" } };
  return { attest: attestVerify({ env: RENV, offer, site: SITE, use: USE, tech: null, result }), result };
}

test("a report tells the route once, after the PDF was made; not when it is off, forged or failed", async () => {
  const told = [];
  const deps = { env: RENV, limited: async () => false, render: async () => new Uint8Array([37, 80, 68, 70]), onDone: (o) => told.push(o) };
  const s = signed();
  assert.ok(s.attest);
  assert.equal((await handleOfferReport(reportPost({ ...s, lang: "en" }), deps)).status, 200);
  assert.deepEqual(told, [{ lang: "en" }]);

  told.length = 0;
  assert.equal((await handleOfferReport(reportPost({ ...s, lang: "ro" }), { ...deps, env: {} })).status, 404);
  const forged = JSON.parse(JSON.stringify(s));
  forged.result.assessment.asOf = "2030-01-01";
  assert.equal((await handleOfferReport(reportPost(forged), deps)).status, 400);
  assert.equal((await handleOfferReport(reportPost({ ...s, lang: "ro" }), { ...deps, render: async () => { throw new Error("chromium"); } })).status, 500);
  assert.equal((await handleOfferReport(reportPost({ ...s, lang: "ro" }), { ...deps, limited: async () => true })).status, 429);
  assert.deepEqual(told, [], "nothing counted without a PDF");

  const thrown = await handleOfferReport(reportPost({ ...s, lang: "ro" }), { ...deps, onDone: () => { throw new Error("count failed"); } });
  assert.equal(thrown.status, 200, "a count that throws cannot change the report");
});

// ---------------------------------------------------------------- the routes
test("each route counts its own step, behind the lock, after the answer, and passes nothing about the visitor", () => {
  const want = {
    "../app/api/offer-assess/route.js": [/countStep\("check_done", lang\)/],
    "../app/api/offer-read/route.js": [/countStep\(ok \? "read_ok" : "read_fail", lang\)/],
    "../app/api/offer-report/route.js": [/countStep\("report_done", lang\)/],
    "../app/api/my/analyses/route.js": [/status === 201/, /countStep\("saved", "any"\)/],
  };
  for (const [file, patterns] of Object.entries(want)) {
    const code = noComments(src(file));
    assert.match(code, /import \{ after \} from "next\/server"/, file);
    assert.match(code, /import \{ countingOn, countStep \} from "(\.\.\/)+lib\/funnelCount\.js"/, file);
    for (const p of patterns) assert.match(code, p, file);
    assert.match(code, /countingOn\(\)\)? ?(&&|\)) ?after\(\(\) => countStep\(/, file + ": the count goes through countingOn() and after()");
    assert.equal((code.match(/countStep\(/g) || []).length, 1, file + ": one count per route");
    assert.equal(/countStep\([^)]*\b(ip|req|user|body|offer)\b/.test(code), false, file + ": nothing about the visitor goes to a count");
  }
});

test("the check page sends its language with the check, and the check never reads it for the assessment", () => {
  const page = src("../app/_verify/check.js");
  assert.match(page, /fetch\("\/api\/offer-assess",[^\n]*JSON\.stringify\(\{ \.\.\.body, lang \}\)/);
  const route = noComments(src("./assessRoute.js"));
  assert.equal((route.match(/body\.lang/g) || []).length, 1, "body.lang is read once, for the count only");
});

// ---------------------------------------------------------------- reading the totals (scripts/funnel-counts.mjs)
test("the weekly reading: every key a day can have, weeks from Monday, and shares only where there were checks", async () => {
  const { dayKeys, daysBetween, weekOf, weeklyTotals } = await import("./funnelCount.js");
  const { parseArgs, formatWeek } = await import("../scripts/funnel-counts.mjs");
  assert.equal(dayKeys("2026-12-15").length, 5 * 4);
  assert.ok(dayKeys("2026-12-15").every((k) => /^vm:count:v1:2026-12-15:[a-z_]+:(ro|ru|en|any)$/.test(k.key)));
  assert.deepEqual(daysBetween("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  assert.equal(weekOf("2026-12-15"), "2026-12-14", "a Tuesday belongs to the Monday before");
  assert.equal(weekOf("2026-12-14"), "2026-12-14");
  assert.equal(weekOf("2026-12-20"), "2026-12-14", "Sunday ends the week");

  const weeks = weeklyTotals([
    { day: "2026-12-15", step: "check_done", lang: "ro", n: 6 },
    { day: "2026-12-16", step: "check_done", lang: "ru", n: 4 },
    { day: "2026-12-16", step: "report_done", lang: "ro", n: 2 },
    { day: "2026-12-17", step: "saved", lang: "any", n: 1 },
    { day: "2026-12-21", step: "check_done", lang: "ro", n: 1 },
    { day: "2026-12-21", step: "made_up", lang: "ro", n: 9 },
    { day: "2026-12-21", step: "read_ok", lang: "ro", n: "x" },
  ]);
  assert.deepEqual(weeks.map((w) => w.week), ["2026-12-14", "2026-12-21"]);
  assert.deepEqual(weeks[0].total, { read_ok: 0, read_fail: 0, check_done: 10, report_done: 2, saved: 1 });
  assert.deepEqual(weeks[0].byLang.check_done, { ro: 6, ru: 4 });
  const text = formatWeek(weeks[0]);
  assert.match(text, /of 10 checks: report 20%, saved 10%/);
  assert.equal(/readings/.test(text), false, "no reading share without readings");
  assert.equal(/checks:/.test(formatWeek(weeklyTotals([{ day: "2026-12-15", step: "read_ok", lang: "ro", n: 1 }])[0])), false, "no check share without checks");

  assert.deepEqual(parseArgs([], "2026-12-15"), { from: "2026-11-18", to: "2026-12-15" }, "four weeks by default");
  assert.deepEqual(parseArgs(["--from", "2026-12-01", "--to", "2026-12-07"]), { from: "2026-12-01", to: "2026-12-07" });
  assert.ok(parseArgs(["--from", "2026-12-08", "--to", "2026-12-07"]).error);
  assert.ok(parseArgs(["--from", "12/01/2026"]).error);
  assert.ok(parseArgs(["--from", "2024-01-01", "--to", "2026-12-07"]).error, "older than the totals are kept");
});

test("the reading script only reads, and never prints the Upstash address or token", () => {
  const code = noComments(src("../scripts/funnel-counts.mjs"));
  assert.match(code, /\["MGET", \.\.\.keys\]/);
  assert.equal(/"(SET|INCR|DEL|EXPIRE|FLUSHDB|FLUSHALL)"|\/(set|incr|del)\//i.test(code), false, "no command that changes anything");
  assert.equal(/console\.(log|error)\([^)]*\b(url|token|base)\b/.test(code), false, "the address and the token are never printed");
});
