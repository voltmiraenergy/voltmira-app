import { test } from "node:test";
import assert from "node:assert/strict";
import { scrubEvent, isConsumerPath } from "./sentryScrub.js";

const SECRET = "Strada Exemplu 7, Chisinau; IBAN MD24AG000225100013104168";
const event = (url) => ({
  message: "boom",
  request: { url, method: "POST", data: { text: SECRET }, query_string: "address=" + encodeURIComponent(SECRET), cookies: { a: "b" }, headers: { cookie: "a=b", authorization: "Bearer x", "x-forwarded-for": "1.2.3.4", accept: "*/*" } },
  user: { ip_address: "1.2.3.4" }, extra: { body: SECRET },
  breadcrumbs: [{ category: "fetch", message: SECRET, data: { url: "/api/estimate?address=" + SECRET } }],
});

test("consumer paths are recognised, the installer app's are not", () => {
  for (const p of ["/api/offer-read", "/api/offer-assess", "/api/bill-read", "/api/estimate", "/api/quote-check", "/verify", "/en/verify", "/ru/verify",
    "/my", "/my/properties", "/my/analyses/3f2b8c1e-5a4d-4e6f-9b7a-0c1d2e3f4a5b", "/my/auth/confirm", "/api/my/session", "/api/my/analyses"]) assert.equal(isConsumerPath(p), true, p);
  for (const p of ["/projects/1", "/api/export-projects", "/", "/en", "/privacy", "/dashboard", "/settings", "/login", "/myth", "/api/myriad"]) assert.equal(isConsumerPath(p), false, p);
});

test("an error from a consumer route leaves with no body, no query string, no cookies, no caller address, no breadcrumb content", () => {
  const out = scrubEvent(event("https://voltmira.com/api/offer-read?address=" + encodeURIComponent(SECRET)));
  assert.equal(out.request.url, "https://voltmira.com/api/offer-read");
  for (const k of ["data", "query_string", "cookies"]) assert.equal(k in out.request, false, k);
  assert.deepEqual(Object.keys(out.request.headers), ["accept"]);
  assert.equal("user" in out, false);
  assert.equal("extra" in out, false);
  assert.equal(JSON.stringify(out).includes("Exemplu"), false, "the content is nowhere in the report");
  assert.equal(JSON.stringify(out).includes("MD24"), false);
  assert.equal(out.message, "boom", "what went wrong is kept");
});

test("breadcrumbs in the older object shape are scrubbed too", () => {
  const e = event("https://voltmira.com/api/bill-read");
  e.breadcrumbs = { values: e.breadcrumbs };
  assert.equal(JSON.stringify(scrubEvent(e)).includes("Exemplu"), false);
});

test("an installer-app error is reported as before", () => {
  const e = event("https://voltmira.com/projects/1?x=1");
  const out = scrubEvent(e);
  assert.equal(out.request.data.text, SECRET);
  assert.equal(out.request.url, "https://voltmira.com/projects/1?x=1");
});

test("an event with no request passes through", () => {
  assert.deepEqual(scrubEvent({ message: "x" }), { message: "x" });
});
