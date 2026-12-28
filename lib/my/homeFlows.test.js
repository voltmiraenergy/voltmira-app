// lib/my/homeFlows.test.js: the home after the check over HTTP, end to end: the real handlers (lib/my/homeApi.js), the real Supabase client,
// and lib/my/testing/fakeSupabase.js, whose database is a real Postgres running the real migrations (001 and 002) with row level security on.
// Two people: what one types about their home is never visible to, or changeable by, the other.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startFakeSupabase } from "./testing/fakeSupabase.js";
import { createSessionClient } from "./client.js";
import { handleAuthStart, handleAuthVerify } from "./auth.js";
import * as api from "./api.js";
import * as home from "./homeApi.js";
import * as repo from "./repo.js";
import { attest } from "./attest.js";
import { assessOffer, cleanInput } from "../assessOffer.js";
import DEMOS from "../../app/_verify/demoData.json" with { type: "json" };

const SECRET = "h".repeat(40);
const ORIGIN = "http://localhost";
let fake, env;

before(async () => {
  fake = await startFakeSupabase();
  // MY_EMAIL_CODE=on: these flows sign in with an e-mailed code, kept behind that switch since the password sign-in (2026-12-24)
  env = { CONSUMER_SUPABASE_URL: fake.url, CONSUMER_SUPABASE_ANON_KEY: fake.anonKey, ANALYSIS_SIGNING_SECRET: SECRET, MY_EMAIL_CODE: "on", NODE_ENV: "test" };
});
after(async () => { await fake.close(); });

class Jar {
  constructor() { this.m = new Map(); }
  absorb(res) {
    for (const sc of res.headers.getSetCookie()) {
      const [pair, ...attrs] = sc.split("; ");
      const i = pair.indexOf("=");
      if (attrs.some((a) => /^Max-Age=0$/i.test(a))) this.m.delete(pair.slice(0, i)); else this.m.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  }
  get header() { return [...this.m].map(([k, v]) => `${k}=${v}`).join("; "); }
}
function req(method, path, { body, jar, site = "same-origin" } = {}) {
  const h = new Headers();
  if (site) h.set("sec-fetch-site", site);
  h.set("origin", site === "cross-site" ? "https://evil.example" : ORIGIN);
  if (jar && jar.header) h.set("cookie", jar.header);
  if (body !== undefined) h.set("content-type", "application/json");
  return new Request(ORIGIN + path, { method, headers: h, body: body === undefined || method === "GET" ? undefined : JSON.stringify(body) });
}
// one clock for the server and for the signature, so the signed check is never "from the future" whatever the real time is
const NOW = Date.parse("2026-12-20T10:00:00Z");
const deps = (over = {}) => ({ env, ip: "203.0.113.9", limited: async () => false, now: () => NOW, ...over });
const call = async (fn, r, jar, ...rest) => { const res = await fn(r, deps(), ...rest); if (jar) jar.absorb(res); return res; };
const status = async (p) => (await p).status;

let seq = 0;
async function signIn(label) {
  const email = `${label}${++seq}@example.test`;
  const jar = new Jar();
  assert.equal((await call(handleAuthStart, req("POST", "/api/my/auth/start", { body: { email } }))).status, 200);
  const { code } = fake.mail(email);
  assert.equal((await call(handleAuthVerify, req("POST", "/api/my/auth/verify", { body: { email, code }, jar }), jar)).status, 200);
  return { jar, db: createSessionClient({ env, getAll: () => [...jar.m].map(([name, value]) => ({ name, value: decodeURIComponent(value) })), setAll: () => {} }) };
}
async function property(u, name = "Casa") {
  const r = await call(api.createProperty, req("POST", "/api/my/properties", { body: { name, category: "residential", location: "Chisinau" }, jar: u.jar }), u.jar);
  assert.equal(r.status, 201);
  return (await r.json()).id;
}
async function savedCheck(u, propertyId) {
  const demo = DEMOS.find((d) => d.id === "home");
  const c = demo.check;
  const input = cleanInput({ offer: demo.offer, site: { market: "MD", operator: c.operator, kind: c.kind, profile: c.profile, address: c.address }, use: { kwhYear: c.use } });
  const a = assessOffer({ offer: demo.offer, site: input.site, sun: null, use: input.use, tech: input.tech, assumptions: input.assumptions, climate: null, clipping: null, today: "2026-11-06" });
  const s = { inputs: { offer: demo.offer, site: input.site, use: input.use }, result: { assessment: a.assessment, notices: { sun: "no_address", climate: "none", clipping: "none" } }, method: { econ: a.assessment.calc.economics, assess: a.assessment.version, asOf: a.assessment.asOf } };
  const body = { attest: attest({ kind: "verify", inputs: s.inputs, result: s.result, method: s.method }, { secret: SECRET, now: NOW }), result: s.result, propertyId };
  const r = await call(api.saveAnalysis, req("POST", "/api/my/analyses", { body, jar: u.jar }), u.jar);
  assert.equal(r.status, 201);
  return { id: (await r.json()).id, codes: a.assessment.questions.map((q) => q.code) };
}

test("bills: a month is saved once; the same month again replaces it; a bad bill is named field by field; it can be deleted", async () => {
  const a = await signIn("hb");
  const pid = await property(a);
  const path = `/api/my/properties/${pid}/bills`;
  let r = await call(home.saveBillApi, req("POST", path, { body: { month: "2026-11", kwh: "412,5", amount: "1 077,13" }, jar: a.jar }), a.jar, pid);
  assert.equal(r.status, 201);
  r = await call(home.saveBillApi, req("POST", path, { body: { month: "2026-11", kwh: 420, amount: 1100 }, jar: a.jar }), a.jar, pid);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).replaced, true);
  const list = await repo.listBills(a.db, pid);
  assert.equal(list.rows.length, 1);
  assert.deepEqual([String(list.rows[0].month).slice(0, 10), Number(list.rows[0].kwh), Number(list.rows[0].amount), list.rows[0].currency], ["2026-11-01", 420, 1100, "MDL"]);
  r = await call(home.saveBillApi, req("POST", path, { body: { month: "2027-06", kwh: -3, amount: "x" }, jar: a.jar }), a.jar, pid);
  assert.deepEqual([r.status, (await r.json()).fields], [400, { month: "invalid", kwh: "out_of_range", amount: "invalid" }]);
  assert.equal(await status(call(home.deleteBillApi, req("DELETE", `${path}?month=2026-11`, { jar: a.jar }), a.jar, pid, "2026-11")), 200);
  assert.equal(await status(call(home.deleteBillApi, req("DELETE", `${path}?month=2026-11`, { jar: a.jar }), a.jar, pid, "2026-11")), 404);
  assert.equal((await repo.listBills(a.db, pid)).rows.length, 0);
});

test("readings work the same way, one per month", async () => {
  const a = await signIn("hr");
  const pid = await property(a);
  const path = `/api/my/properties/${pid}/readings`;
  assert.equal(await status(call(home.saveReadingApi, req("POST", path, { body: { month: "2026-07", kwh: 903.26 }, jar: a.jar }), a.jar, pid)), 201);
  assert.equal(await status(call(home.saveReadingApi, req("POST", path, { body: { month: "2026-07", kwh: 910 }, jar: a.jar }), a.jar, pid)), 200);
  assert.equal(await status(call(home.saveReadingApi, req("POST", path, { body: { month: "2026-08", kwh: 880 }, jar: a.jar }), a.jar, pid)), 201);
  const rows = (await repo.listReadings(a.db, pid)).rows;
  assert.deepEqual(rows.map((x) => [String(x.month).slice(0, 7), Number(x.kwh)]), [["2026-07", 910], ["2026-08", 880]]);
});

test("the home file: an entry is added, changed and deleted; the dates and sizes are checked", async () => {
  const a = await signIn("hi");
  const pid = await property(a);
  let r = await call(home.createItemApi, req("POST", `/api/my/properties/${pid}/items`, { body: { kind: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", serial: "2306141234", warrantyUntil: "2036-04-10", nextService: "2027-04-10" }, jar: a.jar }), a.jar, pid);
  assert.equal(r.status, 201);
  const { id } = await r.json();
  r = await call(home.updateItemApi, req("PATCH", `/api/my/items/${id}`, { body: { kind: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", serial: "2306141234", warrantyUntil: "2036-04-10", nextService: "2027-05-01", note: "Serviced by Solar Nord" }, jar: a.jar }), a.jar, id);
  assert.equal(r.status, 200);
  const row = (await repo.listItems(a.db, pid)).rows[0];
  assert.equal(String(row.next_service).slice(0, 10), "2027-05-01");
  assert.equal(row.note, "Serviced by Solar Nord");
  r = await call(home.updateItemApi, req("PATCH", `/api/my/items/${id}`, { body: { kind: "inverter", installedOn: "2026-04-10", warrantyUntil: "2025-01-01" }, jar: a.jar }), a.jar, id);
  assert.deepEqual([r.status, (await r.json()).fields], [400, { warrantyUntil: "before_install" }]);
  assert.equal(await status(call(home.deleteItemApi, req("DELETE", `/api/my/items/${id}`, { jar: a.jar }), a.jar, id)), 200);
  assert.equal((await repo.listItems(a.db, pid)).rows.length, 0);
});

test("questions: only a question the saved check asks can be marked; it moves from asked to answered with a note, and back to not asked", async () => {
  const a = await signIn("hq");
  const pid = await property(a);
  const check = await savedCheck(a, pid);
  assert.ok(check.codes.length > 0, "the demo offer leaves questions for the installer");
  const code = check.codes[0];
  const path = `/api/my/analyses/${check.id}/questions`;
  assert.equal(await status(call(home.saveQuestionApi, req("POST", path, { body: { code, status: "asked" }, jar: a.jar }), a.jar, check.id)), 200);
  assert.equal(await status(call(home.saveQuestionApi, req("POST", path, { body: { code, status: "answered", answer: "12 years on the inverter" }, jar: a.jar }), a.jar, check.id)), 200);
  let states = (await repo.listQuestionStates(a.db, check.id)).rows;
  assert.deepEqual(states.map((s) => [s.code, s.status, s.answer]), [[code, "answered", "12 years on the inverter"]]);
  const notAsked = "q_zz_not_in_this_check";
  let r = await call(home.saveQuestionApi, req("POST", path, { body: { code: notAsked, status: "asked" }, jar: a.jar }), a.jar, check.id);
  assert.deepEqual([r.status, (await r.json()).fields], [400, { code: "invalid" }]);
  assert.equal(await status(call(home.saveQuestionApi, req("POST", path, { body: { code, status: null }, jar: a.jar }), a.jar, check.id)), 200);
  states = (await repo.listQuestionStates(a.db, check.id)).rows;
  assert.equal(states.length, 0);
});

test("another person can neither see nor change any of it, nor attach a row to someone else's property or check", async () => {
  const a = await signIn("ha"), b = await signIn("hx");
  const pid = await property(a);
  const check = await savedCheck(a, pid);
  await call(home.saveBillApi, req("POST", `/api/my/properties/${pid}/bills`, { body: { month: "2026-10", kwh: 300, amount: 810 }, jar: a.jar }), a.jar, pid);
  const item = await (await call(home.createItemApi, req("POST", `/api/my/properties/${pid}/items`, { body: { kind: "panels", maker: "Jinko", qty: 15 }, jar: a.jar }), a.jar, pid)).json();
  // B writes to A's property: not found (the database refuses the link to a property B does not own)
  assert.equal(await status(call(home.saveBillApi, req("POST", `/api/my/properties/${pid}/bills`, { body: { month: "2026-10", kwh: 1, amount: 1 }, jar: b.jar }), b.jar, pid)), 404);
  assert.equal(await status(call(home.saveReadingApi, req("POST", `/api/my/properties/${pid}/readings`, { body: { month: "2026-10", kwh: 1 }, jar: b.jar }), b.jar, pid)), 404);
  assert.equal(await status(call(home.createItemApi, req("POST", `/api/my/properties/${pid}/items`, { body: { kind: "panels" }, jar: b.jar }), b.jar, pid)), 404);
  assert.equal(await status(call(home.deleteBillApi, req("DELETE", "/x", { jar: b.jar }), b.jar, pid, "2026-10")), 404);
  assert.equal(await status(call(home.updateItemApi, req("PATCH", "/x", { body: { kind: "battery" }, jar: b.jar }), b.jar, item.id)), 404);
  assert.equal(await status(call(home.deleteItemApi, req("DELETE", "/x", { jar: b.jar }), b.jar, item.id)), 404);
  assert.equal(await status(call(home.saveQuestionApi, req("POST", "/x", { body: { code: check.codes[0], status: "asked" }, jar: b.jar }), b.jar, check.id)), 404);
  // B reads nothing of A's
  assert.equal((await repo.listBills(b.db, pid)).rows.length, 0);
  assert.equal((await repo.listItems(b.db)).rows.length, 0);
  // A's rows are untouched
  assert.equal(Number((await repo.listBills(a.db, pid)).rows[0].kwh), 300);
  assert.equal((await repo.listItems(a.db, pid)).rows[0].kind, "panels");
});

test("every home route refuses a request with no session (401), a cross-site request (403) and a body that is not JSON (400)", async () => {
  const a = await signIn("hs");
  const pid = await property(a);
  const anon = new Jar();
  for (const [fn, method, body, id] of [[home.saveBillApi, "POST", { month: "2026-10", kwh: 1, amount: 1 }, pid], [home.saveReadingApi, "POST", { month: "2026-10", kwh: 1 }, pid], [home.createItemApi, "POST", { kind: "panels" }, pid], [home.saveQuestionApi, "POST", { code: "q_warranty", status: "asked" }, pid]]) {
    assert.equal(await status(call(fn, req(method, "/x", { body, jar: anon }), anon, id)), 401);
    assert.equal(await status(call(fn, req(method, "/x", { body, jar: a.jar, site: "cross-site" }), a.jar, id)), 403);
    const raw = new Request(ORIGIN + "/x", { method, headers: { "sec-fetch-site": "same-origin", origin: ORIGIN, cookie: a.jar.header, "content-type": "application/json" }, body: "not json" });
    assert.equal(await status(call(fn, raw, a.jar, id)), 400);
  }
});

test("deleting the property takes its bills, readings and home file with it; deleting the check takes its question states", async () => {
  const a = await signIn("hd");
  const pid = await property(a);
  const check = await savedCheck(a, pid);
  await call(home.saveBillApi, req("POST", "/x", { body: { month: "2026-10", kwh: 300, amount: 810 }, jar: a.jar }), a.jar, pid);
  await call(home.saveReadingApi, req("POST", "/x", { body: { month: "2026-10", kwh: 300 }, jar: a.jar }), a.jar, pid);
  await call(home.createItemApi, req("POST", "/x", { body: { kind: "meter" }, jar: a.jar }), a.jar, pid);
  await call(home.saveQuestionApi, req("POST", "/x", { body: { code: check.codes[0], status: "asked" }, jar: a.jar }), a.jar, check.id);
  assert.equal(await status(call(api.deleteAnalysis, req("DELETE", "/x", { jar: a.jar }), a.jar, check.id)), 200);
  assert.equal((await repo.listQuestionStates(a.db)).rows.length, 0);
  assert.equal(await status(call(api.deleteProperty, req("DELETE", "/x", { jar: a.jar }), a.jar, pid)), 200);
  const left = await fake.db.query("select (select count(*) from public.home_bills) b, (select count(*) from public.home_readings) r, (select count(*) from public.home_items where property_id = $1) i", [pid]);
  assert.equal(Number(left.rows[0].i), 0);
  assert.equal((await repo.listBills(a.db, pid)).rows.length, 0);
  assert.equal((await repo.listReadings(a.db, pid)).rows.length, 0);
});
