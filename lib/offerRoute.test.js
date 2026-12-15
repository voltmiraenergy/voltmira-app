import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { handleOfferRead, offerReadEnabled, offerReadMock, offerReadGate, offerReadPilot, OFFER_LIMITS, MAX_BODY_BYTES, SHEET_LIMITS, IMAGE_LIMITS, checkImages } from "./offerRoute.js";
import { OFFER_SCHEMA } from "./offerReader.js";
import { toWire } from "./wireSchema.js";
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
    client: { messages: { create: async (req) => { c.n++; c.req = req; return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(toWire(OFFER_SCHEMA, MOCK_RAW)) }] }; } } },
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
  // with a shared limiter, production still waits for the reader's evaluation gate (or a pilot the owner switches on), tested below
  const SAFE = { ...PROD, UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" };
  assert.equal(offerReadEnabled(SAFE, { validated: true }), true);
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
  for (const f of ["offerRoute.js", "offerReader.js", "offerMock.js", "offerModel.js", "consumerLimit.js", "readerStatus.js", "datasheetReader.js", "datasheetMock.js", "docMerge.js", "docSet.js", "wireSchema.js"]) {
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

// ---------- several documents, datasheets and page images (Phase 2)

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 7)]).toString("base64");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 7)]).toString("base64");
const postTo = (url, b) => new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });

test("a datasheet is read under its own limits, named in the address so they are counted before the body is read", async () => {
  const { c, deps } = rig({ env: { OFFER_READ: "mock" }, client: null });
  const res = await handleOfferRead(postTo("http://localhost/api/offer-read?role=datasheet", good({ doc: "D3" })), deps);
  const j = await body(res);
  assert.equal(res.status, 200);
  assert.equal(j.mock, true);
  assert.deepEqual(j.sheets.map((s) => [s.kind, s.doc]), [["module", "D3"], ["inverter", "D3"]]);
  assert.deepEqual(c.limited, ["sheetread:min:1.2.3.4", "sheetread:day:1.2.3.4", "sheetread:everyone"]);
  assert.ok(SHEET_LIMITS.perIpDay[0] >= OFFER_LIMITS.perIpDay[0]);
  const limitedFirst = await handleOfferRead(postTo("http://localhost/api/offer-read?role=datasheet", "not json at all"), { ...deps, limited: async () => true });
  assert.equal(limitedFirst.status, 429, "over the limit: refused before the body is looked at");
});

test("an offer's second document gets the document's id; the development mock shows a disagreement for it", async () => {
  const { deps } = rig({ env: { OFFER_READ: "mock" }, client: null });
  const a = await body(await handleOfferRead(post(good({ doc: "D1" })), deps));
  const b = await body(await handleOfferRead(post(good({ doc: "D2", variant: 1, fileName: "anexa.xlsx", source: "xlsx" })), deps));
  assert.equal(a.offer.stated.priceTotal.source.doc, "D1");
  assert.deepEqual([b.offer.stated.priceTotal.value, b.offer.stated.priceTotal.source.doc], [74067.2, "D2"]);
});

test("page images are taken only as what their first bytes say they are, within the limits", async () => {
  assert.equal(checkImages([{ n: 1, media: "image/jpeg", data: JPEG }]).ok, true);
  assert.equal(checkImages([{ n: 1, media: "image/png", data: PNG }]).ok, true);
  assert.equal(checkImages([{ n: 1, media: "image/png", data: JPEG }]).ok, false, "a JPEG said to be a PNG");
  assert.equal(checkImages([{ n: 1, media: "image/jpeg", data: Buffer.from("<svg onload=alert(1)>").toString("base64") }]).ok, false);
  assert.equal(checkImages([{ n: 1, media: "image/gif", data: JPEG }]).ok, false);
  assert.equal(checkImages([{ n: 1, media: "image/jpeg", data: "not base64!" }]).ok, false);
  assert.equal(checkImages([{ n: 0, media: "image/jpeg", data: JPEG }]).ok, false);
  assert.equal(checkImages([]).ok, false);
  assert.deepEqual(checkImages(Array.from({ length: DOC_LIMITS.pagesSent + 1 }, (_, i) => ({ n: i + 1, media: "image/jpeg", data: JPEG }))), { ok: false, error: "too_large", status: 413 });
  const big = "A".repeat(IMAGE_LIMITS.pageChars + 4);
  assert.equal(checkImages([{ n: 1, media: "image/jpeg", data: "/9j/" + big }]).error, "too_large");
});

test("a scan is read from its images: sent to the model each after its page marker, its values marked as read from an image", async () => {
  const { c, deps } = rig();
  const res = await handleOfferRead(post({ consent: true, source: "scan", lang: "ro", fileName: "scan.pdf", doc: "D1", images: [{ n: 1, media: "image/jpeg", data: JPEG }, { n: 2, media: "image/png", data: PNG }] }), deps);
  const j = await body(res);
  assert.equal(res.status, 200);
  assert.deepEqual(c.req.messages[0].content.slice(0, 4).map((b) => b.type), ["text", "image", "text", "image"]);
  assert.equal(c.req.messages[0].content[2].text, "=== Page 2 ===");
  assert.deepEqual([j.offer.origin, j.offer.lines[0].quantity.source.kind, j.offer.lines[0].quantity.source.check, j.offer.lines[0].quantity.source.doc], ["scan", "scan", "scan", "D1"]);
  const noConsent = await handleOfferRead(post({ source: "scan", images: [{ n: 1, media: "image/jpeg", data: JPEG }] }), rig().deps);
  assert.equal(noConsent.status, 400);
  const wrongSource = await handleOfferRead(post({ consent: true, source: "pdf", images: [{ n: 1, media: "image/jpeg", data: JPEG }] }), rig().deps);
  assert.equal(wrongSource.status, 400);
});

test("text stays within its own, smaller limit even though images may be larger", async () => {
  const huge = good({ pages: [page(1, "x".repeat(MAX_BODY_BYTES + 10))] });
  assert.equal((await handleOfferRead(post(huge), rig().deps)).status, 413);
  const tooBig = await handleOfferRead(post("{}", { "content-length": String(IMAGE_LIMITS.bodyBytes + 1) }), rig().deps);
  assert.equal(tooBig.status, 413);
});

test("in production the reader waits for its evaluation gate: off until it passes, or on as a labelled pilot the owner switches on", async () => {
  const SAFE = { ...ON, NODE_ENV: "production", UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" };
  const NOT = { validated: false, report: null }, PASSED = { validated: true, report: "docs/features/offer-reading-eval.md" };
  // the gate not passed: off, whatever else is set
  assert.equal(offerReadGate(SAFE, NOT), false);
  assert.equal(offerReadEnabled(SAFE, NOT), false);
  assert.equal(offerReadEnabled(SAFE), false, "today's status (not validated) keeps production off");
  assert.equal(offerReadEnabled({ ...SAFE, OFFER_READ_PILOT: "yes" }, NOT), false, "only the exact word on opens a pilot");
  // a pilot: on, and said to be a pilot; it does not make the reader validated
  const PILOT = { ...SAFE, OFFER_READ_PILOT: "on" };
  assert.equal(offerReadEnabled(PILOT, NOT), true);
  assert.equal(offerReadPilot(PILOT, NOT), true);
  // the pilot still needs everything else: the switch, the key, the shared limiter
  assert.equal(offerReadEnabled({ ...PILOT, OFFER_READ: "" }, NOT), false);
  assert.equal(offerReadEnabled({ ...PILOT, ANTHROPIC_API_KEY: "" }, NOT), false);
  assert.equal(offerReadEnabled({ ...PILOT, UPSTASH_REDIS_REST_URL: "" }, NOT), false);
  // the gate passed: on, and no longer a pilot
  assert.equal(offerReadEnabled(SAFE, PASSED), true);
  assert.equal(offerReadPilot(PILOT, PASSED), false);
  // outside production the switch alone decides, so the reader can be developed and measured
  assert.equal(offerReadEnabled({ ...ON, NODE_ENV: "development" }, NOT), true);
  // the page is told: a pilot keeps the "not tested on real offers" note because validated stays false
  const res = await handleOfferRead(new Request("http://localhost/api/offer-read"), { env: PILOT, limited: async () => false, client: null });
  const j = await body(res);
  assert.deepEqual([j.enabled, j.validated, j.pilot], [true, false, true]);
  const off = await body(await handleOfferRead(new Request("http://localhost/api/offer-read"), { env: SAFE, limited: async () => false, client: null }));
  assert.deepEqual([off.enabled, off.pilot], [false, false]);
});
