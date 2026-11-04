import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { handleOfferRead, offerReadEnabled, offerReadMock, OFFER_LIMITS, MAX_BODY_BYTES } from "./offerRoute.js";
import { MOCK_TEXT, MOCK_RAW } from "./offerMock.js";
import { DOC_LIMITS } from "./docLimits.js";
import { READER_STATUS } from "./readerStatus.js";

const ON = { OFFER_READ: "on", ANTHROPIC_API_KEY: "test-key-not-real" };
const post = (body, headers = {}) => new Request("http://localhost/api/offer-read", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const page = (n, text = MOCK_TEXT) => ({ n, label: "", text });
const good = (over = {}) => ({ consent: true, source: "pdf", lang: "ro", fileName: "oferta.pdf", pages: [page(1)], ...over });
const rig = (over = {}) => {
  const c = { n: 0, req: null, limited: [] };
  const deps = {
    env: ON, ip: "1.2.3.4",
    limited: async (key) => { c.limited.push(key); return false; },
    client: { messages: { create: async (req) => { c.n++; c.req = req; return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(MOCK_RAW) }] }; } } },
    ...over,
  };
  return { c, deps };
};
const body = (res) => res.json();

test("the page can ask whether reading is on, and it is on only with the switch, the key and a safe limiter", async () => {
  assert.equal(offerReadEnabled({}), false);
  assert.equal(offerReadEnabled({ OFFER_READ: "on" }), false);
  assert.equal(offerReadEnabled({ ANTHROPIC_API_KEY: "k" }), false);
  assert.equal(offerReadEnabled(ON), true);
  const PROD = { ...ON, NODE_ENV: "production", SUPABASE_SERVICE_ROLE_KEY: "service-key-not-real" };
  assert.equal(offerReadEnabled(PROD), false, "production with only the live database to count in: off");
  assert.equal(offerReadEnabled({ ...PROD, UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" }), true);
  const off = await handleOfferRead(new Request("http://localhost/api/offer-read"), { env: {}, limited: async () => false, client: null });
  assert.equal(off.status, 200);
  const j = await body(off);
  assert.equal(j.enabled, false);
  assert.equal(j.maxPages, DOC_LIMITS.pagesSent);
  assert.equal(j.validated, false);
  assert.equal((await body(await handleOfferRead(new Request("http://localhost/api/offer-read"), rig().deps))).enabled, true);
});

test("switched off, a request is refused before anything is read", async () => {
  const { c, deps } = rig({ env: {} });
  const res = await handleOfferRead(post(good()), deps);
  assert.equal(res.status, 503);
  assert.deepEqual(await body(res), { error: "unavailable" });
  assert.equal(c.n, 0);
  assert.deepEqual(c.limited, []);
});

test("without consent nothing is read, and the model is never asked", async () => {
  const { c, deps } = rig();
  for (const consent of [undefined, false, "yes", 1, "true"]) {
    const res = await handleOfferRead(post(good({ consent })), deps);
    assert.equal(res.status, 400);
    assert.deepEqual(await body(res), { error: "consent_required" });
  }
  assert.equal(c.n, 0);
});

test("a request that is not what it should be is refused with a code", async () => {
  const { deps } = rig();
  const cases = [
    [post("not json"), 400, "bad_request"], [post("[1,2]"), 400, "consent_required"], [post("null"), 400, "bad_request"],
    [post(good({ source: "docx" })), 400, "bad_request"], [post(good({ pages: [] })), 400, "bad_request"], [post(good({ pages: "x" })), 400, "bad_request"],
    [post(good({ pages: [{ n: 0, text: MOCK_TEXT }] })), 400, "bad_request"], [post(good({ pages: [{ n: 1, text: 5 }] })), 400, "bad_request"],
    [post(good({ pages: [page(1, "short")] })), 400, "bad_request"],
    [post(good({ pages: Array.from({ length: DOC_LIMITS.pagesSent + 1 }, (_, i) => page(i + 1)) })), 413, "too_large"],
    [post(good({ padding: "x".repeat(MAX_BODY_BYTES) })), 413, "too_large"],
  ];
  for (const [req, status, error] of cases) {
    const res = await handleOfferRead(req, deps);
    assert.equal(res.status, status, error);
    assert.deepEqual(await body(res), { error });
  }
});

test("a page longer than the limit is cut to it, and twelve full pages are the most that is ever sent", async () => {
  const { c, deps } = rig();
  const res = await handleOfferRead(post(good({ pages: Array.from({ length: DOC_LIMITS.pagesSent }, (_, i) => page(i + 1, MOCK_TEXT + "x".repeat(20000))) })), deps);
  assert.equal(res.status, 200);
  const sent = c.req.messages[0].content[0].source.data;
  assert.ok(sent.length <= DOC_LIMITS.charsSent + DOC_LIMITS.pagesSent * 40, "no more than the limit of characters plus the page markers");
});

test("past its limits a caller is turned away before anything is read, and every limit has its own key", async () => {
  const keys = [];
  const { c, deps } = rig({ limited: async (key) => { keys.push(key); return key === "offerread:everyone"; } });
  const res = await handleOfferRead(post(good()), deps);
  assert.equal(res.status, 429);
  assert.deepEqual(await body(res), { error: "rate" });
  assert.deepEqual(keys, ["offerread:min:1.2.3.4", "offerread:day:1.2.3.4", "offerread:everyone"]);
  assert.equal(c.n, 0);
  assert.deepEqual(OFFER_LIMITS.perIpMinute, [5, 60_000]);
});

test("a proposal is read, and what the model gets is the cleaned text of the pages that were sent", async () => {
  const { c, deps } = rig();
  const res = await handleOfferRead(post(good({ pages: [{ n: 1, label: "Oferta\u0000", text: "a\u0000b‮" + MOCK_TEXT }] })), deps);
  assert.equal(res.status, 200);
  const j = await body(res);
  assert.equal(j.ok, true);
  assert.equal(j.offer.lines.length, 5);
  assert.equal(j.offer.fileName, "oferta.pdf");
  assert.equal(c.n, 1);
  const sent = c.req.messages[0].content[0].source.data;
  assert.equal(/[\u0000‮]/.test(sent), false);
  assert.match(sent, /=== Page 1 ===\nab/);
});

test("what goes wrong in the reading comes back as its code", async () => {
  const { deps } = rig({ client: { messages: { create: async () => { throw Object.assign(new Error("x"), { status: 429 }); } } } });
  const res = await handleOfferRead(post(good()), deps);
  assert.equal(res.status, 429);
  assert.deepEqual(await body(res), { error: "rate" });
  const { deps: d2 } = rig({ client: { messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ ...MOCK_RAW, is_solar_offer: false }) }] }) } } });
  const res2 = await handleOfferRead(post(good()), d2);
  assert.equal(res2.status, 422);
  assert.deepEqual(await body(res2), { error: "not_offer" });
});

test("OFFER_READ=mock is a development preview: no key, no model, the request still checked, and off in production", async () => {
  const DEV = { OFFER_READ: "mock", NODE_ENV: "development" };
  assert.equal(offerReadMock(DEV), true);
  assert.equal(offerReadEnabled(DEV), true);
  assert.equal(offerReadMock({ OFFER_READ: "mock", NODE_ENV: "production" }), false);
  assert.equal(offerReadEnabled({ OFFER_READ: "mock", NODE_ENV: "production" }), false);
  assert.equal(offerReadMock({ ...ON, NODE_ENV: "development" }), false, "the real reader is not the preview");
  const deps = { env: DEV, ip: "1.2.3.4", limited: async () => false, client: null };
  assert.equal((await handleOfferRead(post(good({ consent: false })), deps)).status, 400, "consent is still required");
  assert.equal((await handleOfferRead(post(good({ pages: [] })), deps)).status, 400, "and so are pages");
  const res = await handleOfferRead(post(good()), deps);
  const j = await body(res);
  assert.equal(res.status, 200);
  assert.equal(j.mock, true);
  assert.equal(j.offer.lines.length, 5);
  assert.ok(j.flags.some((f) => f.code === "line_math"), "the preview carries one flagged value");
  const csv = await body(await handleOfferRead(post(good({ source: "csv", fileName: "oferta.csv" })), deps));
  assert.equal(csv.offer.origin, "csv", "the preview answers as the kind of file that was chosen");
  assert.equal(csv.offer.fileName, "oferta.csv");
  const prod = await handleOfferRead(post(good()), { ...deps, env: { OFFER_READ: "mock", NODE_ENV: "production" } });
  assert.equal(prod.status, 503, "in production the preview does not exist");
});

test("nothing from a document is written to any log, in any outcome", async () => {
  const SENTINEL = "ZXQ-SECRET-SENTINEL-4471";
  const lines = [];
  const real = {};
  for (const m of ["log", "info", "warn", "error", "debug", "trace"]) { real[m] = console[m]; console[m] = (...a) => lines.push(a.map(String).join(" ")); }
  try {
    const text = SENTINEL + " " + MOCK_TEXT;
    const { deps } = rig();
    await handleOfferRead(post(good({ pages: [page(1, text)] })), deps);
    await handleOfferRead(post(good({ pages: [page(1, text)], consent: false })), deps);
    await handleOfferRead(post(good({ pages: [page(1, text)], source: "nope" })), deps);
    const boom = rig({ client: { messages: { create: async () => { throw new Error(SENTINEL); } } } });
    const res = await handleOfferRead(post(good({ pages: [page(1, text)] })), boom.deps);
    assert.equal((await res.text()).includes(SENTINEL), false);
    const mock = await handleOfferRead(post(good({ pages: [page(1, text)] })), { env: { OFFER_READ: "mock" }, ip: "x", limited: async () => false, client: null });
    assert.equal((await mock.text()).includes(SENTINEL), false);
  } finally { for (const m of Object.keys(real)) console[m] = real[m]; }
  assert.deepEqual(lines, [], "the routes print nothing at all");
});

test("the offer-reading code touches no database, no file system and no cache", () => {
  for (const f of ["offerRoute.js", "offerReader.js", "offerMock.js", "offerModel.js", "consumerLimit.js", "readerStatus.js"]) {
    const src = fs.readFileSync(new URL("./" + f, import.meta.url), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.equal(/supabase/i.test(src), false, f + " must not import the database");
    assert.equal(/\bfrom\s+["']node:fs|require\(["']fs|writeFile|appendFile|createWriteStream/.test(src), false, f + " must not write files");
    assert.equal(/\.from\(|\.insert\(|\.upsert\(|localStorage|indexedDB|caches\./.test(src), false, f + " must not store anything");
  }
  const shell = fs.readFileSync(new URL("../app/api/offer-read/route.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.equal(/supabase/i.test(shell), false);
  const ratelimit = fs.readFileSync(new URL("./consumerLimit.js", import.meta.url), "utf8");
  assert.match(ratelimit, /allowDb: false/);
});

test("the reader is not claimed to be validated unless its evaluation report says the gate was passed", () => {
  assert.equal(typeof READER_STATUS.validated, "boolean");
  if (READER_STATUS.validated) {
    const report = fs.readFileSync(new URL("../docs/features/offer-reading-eval.md", import.meta.url), "utf8");
    assert.match(report, /Gate: PASSED/);
  } else {
    assert.equal(READER_STATUS.report, null);
  }
});
