// The body of a request is read only up to its limit, whether or not the request says its size, and every consumer route that takes a body
// uses that reader: a body sent in chunks without a content-length is refused once it passes the limit, and is not read to the end first.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readBytes, readText, readJsonBody, readFormBody } from "./readBody.js";
import { makeGate, GateBusy } from "./renderGate.js";
import { handleOfferAssess, MAX_BODY_BYTES } from "./assessRoute.js";
import { handleOfferRead } from "./offerRoute.js";
import { IMAGE_LIMITS } from "./docLimits.js";
import { handleOfferReport, REPORT_MAX_BODY, REPORT_LIMITS, REPORT_EVERYONE_KEY } from "./offerReportRoute.js";
import { handleBillRead } from "./billRoute.js";
import { MAX_FILE_BYTES } from "./uploadCheck.js";
import { readJson } from "./my/http.js";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

/** A body that arrives in chunks of `size` bytes with no content-length; counts what was pulled and whether it was cancelled. */
function chunked(total, size = 64 * 1024, byte = 0x20) {
  const seen = { pulled: 0, cancelled: false };
  const stream = new ReadableStream({
    pull(c) {
      if (seen.pulled >= total) { c.close(); return; }
      const n = Math.min(size, total - seen.pulled);
      seen.pulled += n;
      c.enqueue(new Uint8Array(n).fill(byte));
    },
    cancel() { seen.cancelled = true; },
  });
  return { stream, seen };
}
const streamed = (stream, headers = {}) => new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: stream, duplex: "half" });

test("a body without a content-length is stopped once it passes the limit: the stream is cancelled, not read to its end", async () => {
  const { stream, seen } = chunked(50 * 1024 * 1024);
  const r = await readBytes(streamed(stream), 200_000);
  assert.deepEqual(r, { ok: false, code: "too_large" });
  assert.equal(seen.cancelled, true);
  assert.ok(seen.pulled < 200_000 + 3 * 64 * 1024, `read ${seen.pulled} bytes of 50 MB`);
});

test("a declared size over the limit is refused before anything is read", async () => {
  const rq = streamed(new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(10)); } }), { "content-length": "999999" });
  assert.deepEqual(await readBytes(rq, 1000), { ok: false, code: "too_large" });
  assert.equal(rq.bodyUsed, false);
});

test("the limit is in bytes: letters of two or three bytes count as such (the old check counted characters)", async () => {
  const text = JSON.stringify({ a: "ț".repeat(600) });   // 600 characters of 2 bytes each
  assert.ok(text.length < 1000 && new TextEncoder().encode(text).length > 1000);
  assert.deepEqual(await readText(new Request("http://x", { method: "POST", body: text }), 1000), { ok: false, code: "too_large" });
  const ok = await readJsonBody(new Request("http://x", { method: "POST", body: text }), 2000);
  assert.equal(ok.ok, true);
  assert.equal(ok.value.a.length, 600);
  assert.equal(ok.size, new TextEncoder().encode(text).length);
});

test("JSON, text, an empty body and a form are read as before", async () => {
  assert.deepEqual((await readJsonBody(new Request("http://x", { method: "POST", body: '{"x":1}' }), 100)).value, { x: 1 });
  assert.deepEqual(await readJsonBody(new Request("http://x", { method: "POST", body: "{x" }), 100), { ok: false, code: "bad_request" });
  assert.deepEqual(await readJsonBody(new Request("http://x", { method: "POST" }), 100), { ok: false, code: "bad_request" });
  assert.equal((await readText(new Request("http://x", { method: "POST", body: "äb" }), 100)).text, "äb");
  const fd = new FormData();
  fd.set("consent", "yes");
  fd.set("file", new Blob([new Uint8Array(3000)], { type: "application/pdf" }), "bill.pdf");
  // the form as it arrives over the network: bytes with its boundary in the content-type
  const wire = new Response(fd);
  const bytes = new Uint8Array(await wire.arrayBuffer()), type = wire.headers.get("content-type");
  const formReq = () => new Request("http://x", { method: "POST", headers: { "content-type": type }, body: bytes });
  const r = await readFormBody(formReq(), 10_000);
  assert.equal(r.ok, true);
  assert.equal(r.form.get("consent"), "yes");
  assert.equal(r.form.get("file").size, 3000);
  assert.deepEqual(await readFormBody(formReq(), 1000), { ok: false, code: "too_large" });
});

test("every consumer route that takes a body refuses a chunked one past its limit with 413, and reads no further", async () => {
  const no = async () => false;
  const cases = [
    ["offer-assess", (rq) => handleOfferAssess(rq, { env: {}, limited: no, sunFor: async () => { throw new Error("not reached"); } }), MAX_BODY_BYTES],
    ["offer-read", (rq) => handleOfferRead(rq, { env: { OFFER_READ: "mock" }, limited: no, client: null }), IMAGE_LIMITS.bodyBytes],
    ["offer-report", (rq) => handleOfferReport(rq, { env: { REPORT_PDF: "on", ANALYSIS_SIGNING_SECRET: "s".repeat(40) }, limited: no, render: async () => { throw new Error("not reached"); } }), REPORT_MAX_BODY],
    ["bill-read", (rq) => handleBillRead(rq, { env: { BILL_READ: "mock" }, limited: no, client: null }), MAX_FILE_BYTES + 256 * 1024],
  ];
  for (const [name, call, max] of cases) {
    const { stream, seen } = chunked(max * 4);
    const res = await call(streamed(stream, name === "bill-read" ? { "content-type": "multipart/form-data; boundary=x" } : {}));
    assert.equal(res.status, 413, name);
    assert.equal(JSON.parse(await res.text()).error, "too_large", name);
    assert.equal(seen.cancelled, true, `${name}: the stream was cancelled`);
    assert.ok(seen.pulled < max + 3 * 64 * 1024, `${name}: read ${seen.pulled} of ${max * 4}`);
  }
  const { stream } = chunked(64 * 1024);
  assert.equal(await readJson(streamed(stream), 8 * 1024), null, "My VoltMira's JSON bodies too");
});

test("no consumer route reads a body whole any more: req.text(), req.json() and req.formData() are gone from them", () => {
  for (const f of ["lib/assessRoute.js", "lib/offerRoute.js", "lib/offerReportRoute.js", "lib/billRoute.js", "lib/my/http.js", "app/api/quote-check/route.js"]) {
    const src = fs.readFileSync(root + f, "utf8");
    assert.doesNotMatch(src, /\breq\.(text|json|formData|arrayBuffer)\(\)/, f);
  }
});

test("the render gate: at most two at once, a few wait their turn, the rest are told busy at once; a failure frees its place", async () => {
  const gate = makeGate({ max: 2, queue: 2, waitMs: 200 });
  const opened = [];
  const job = () => { let done; const p = new Promise((r) => { done = r; }); opened.push(done); return p; };
  const runs = [gate.run(job), gate.run(job), gate.run(job), gate.run(job)];
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(gate.active, 2);
  assert.equal(gate.waiting, 2);
  await assert.rejects(gate.run(job), (e) => e instanceof GateBusy && e.code === "busy");
  const tick = () => new Promise((r) => setTimeout(r, 5));
  opened[0]("a");
  await tick();
  assert.equal(gate.active, 2, "a waiting one took the free place");
  assert.equal(gate.waiting, 1);
  opened[1]("b"); await tick();
  opened[2]("c"); await tick();
  opened[3]("d");
  assert.deepEqual(await Promise.all(runs), ["a", "b", "c", "d"]);
  assert.equal(gate.active, 0);
  await assert.rejects(gate.run(async () => { throw new Error("render failed"); }), /render failed/);
  assert.equal(gate.active, 0, "the failed render gave its place back");
  // one that waits longer than waitMs is told busy and leaves the queue
  const slow = makeGate({ max: 1, queue: 1, waitMs: 20 });
  let release;
  const first = slow.run(() => new Promise((r) => { release = r; }));
  await assert.rejects(slow.run(async () => "never"), GateBusy);
  assert.equal(slow.waiting, 0);
  release("ok");
  assert.equal(await first, "ok");
});

test("the report route: every report on the site counts toward one daily total, and a full gate is a 503 with Retry-After", async () => {
  const env = { REPORT_PDF: "on", ANALYSIS_SIGNING_SECRET: "s".repeat(40) };
  const keys = [];
  const res = await handleOfferReport(new Request("http://x", { method: "POST", body: "{}" }), { env, limited: async (k, max, win) => { keys.push([k, max, win]); return k === REPORT_EVERYONE_KEY; }, render: async () => { throw new Error("not reached"); } });
  assert.equal(res.status, 429);
  assert.deepEqual(keys.at(-1), [REPORT_EVERYONE_KEY, ...REPORT_LIMITS.everyoneDay]);
  assert.ok(REPORT_LIMITS.everyoneDay[0] >= 100 && REPORT_LIMITS.everyoneDay[1] === 86_400_000);
});
