import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  graph, exchangeCode, listPages, connectPage, disconnectPage, sealPick, openPick, handleLeadgen, catchUpPage, brokenPages,
  metaRedirectUri, STALE_MS,
} from "./metaServer.js";
import { appSecretProof } from "./metaLeads.js";
import { seal, open } from "./secretBox.js";

const KEY = crypto.randomBytes(32);
const CFG = { appId: "1234567890", appSecret: "s".repeat(32), verifyToken: "v".repeat(24), version: "v24.0" };
const CO = "c-1", OTHER_CO = "c-2";
const T0 = Date.UTC(2026, 11, 23, 9, 0, 0);

/** A stand-in for Meta's Graph API: routes by method and path, records every call. */
function fakeMeta(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/v\d+\.\d\//, "");
    const call = { method: init.method || "GET", path, q: Object.fromEntries(u.searchParams) };
    calls.push(call);
    const r = routes(call);
    if (r instanceof Error) throw r;
    const { status = 200, body = {} } = r || { status: 404, body: { error: { message: "no route", code: 803 } } };
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { fetchImpl, calls };
}

/** A small in-memory stand-in for the Supabase client: the calls lib/metaServer.js makes, nothing more. */
function fakeDb({ tables: only = ["meta_pages", "meta_lead_events"], before = null } = {}) {
  const PK = { meta_pages: "page_id", meta_lead_events: "leadgen_id" };
  const tables = Object.fromEntries(only.map((t) => [t, []]));
  const run = (st) => {
    if (before) { const r = before(st, tables); if (r) return r; }
    const t = tables[st.table];
    if (!t) return { data: null, error: { code: "42P01", message: `relation "public.${st.table}" does not exist` } };
    const hit = (r) => st.filters.every((f) => f(r));
    const pk = PK[st.table];
    if (st.op === "select") {
      let rows = t.filter(hit).map((r) => ({ ...r }));
      if (st.order) rows.sort((a, b) => (a[st.order.k] < b[st.order.k] ? -1 : 1) * (st.order.asc ? 1 : -1));
      if (st.limit != null) rows = rows.slice(0, st.limit);
      return { data: st.single ? rows[0] ?? null : rows, error: null };
    }
    if (st.op === "insert") {
      if (t.some((r) => r[pk] === st.row[pk])) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
      t.push({ ...st.row });
      return { data: null, error: null };
    }
    if (st.op === "upsert") {
      const i = t.findIndex((r) => r[pk] === st.row[pk]);
      if (i >= 0) t[i] = { ...t[i], ...st.row }; else t.push({ ...st.row });
      return { data: null, error: null };
    }
    if (st.op === "update") {
      const rows = t.filter(hit);
      for (const r of rows) Object.assign(r, st.patch);
      return { data: st.rows ? rows.map((r) => ({ ...r })) : null, error: null };
    }
    if (st.op === "delete") {
      tables[st.table] = t.filter((r) => !hit(r));
      return { data: null, error: null };
    }
    throw new Error("unexpected " + st.op);
  };
  const from = (table) => {
    const st = { table, op: "select", filters: [], rows: false, single: false, order: null, limit: null };
    const b = {
      select() { if (st.op !== "select") st.rows = true; return b; },
      insert(row) { st.op = "insert"; st.row = row; return b; },
      upsert(row) { st.op = "upsert"; st.row = row; return b; },
      update(patch) { st.op = "update"; st.patch = patch; return b; },
      delete() { st.op = "delete"; return b; },
      eq(k, v) { st.filters.push((r) => r[k] === v); return b; },
      lt(k, v) { st.filters.push((r) => r[k] < v); return b; },
      not(k, op, v) { st.filters.push((r) => (op === "is" && v === null ? r[k] != null : true)); return b; },
      order(k, o = {}) { st.order = { k, asc: o.ascending !== false }; return b; },
      limit(n) { st.limit = n; return b; },
      maybeSingle() { st.single = true; return b; },
      then(ok, bad) { return Promise.resolve().then(() => run(st)).then(ok, bad); },
    };
    return b;
  };
  return { from, tables };
}

const connected = (db, { pageId = "111", companyId = CO, token = "PAGE-TOKEN" } = {}) =>
  db.tables.meta_pages.push({ page_id: pageId, company_id: companyId, page_name: "Solar Sud", token_enc: seal({ t: token }, KEY), broken_at: null });

const LEAD = {
  id: "900", platform: "ig", form_id: "55",
  field_data: [{ name: "full_name", values: ["Ana Rusu"] }, { name: "phone_number", values: ["+37369000000"] }, { name: "factura", values: ["1200"] }],
};

function captureStub({ fail = false, throws = false } = {}) {
  const calls = [];
  const capture = async (_db, l) => {
    calls.push(l);
    if (throws) throw new Error("boom");
    return fail ? { ok: false } : { ok: true, leadId: "L" + calls.length };
  };
  return { capture, calls };
}

test("every Graph call with a token carries the app secret proof; errors say whether to retry", async () => {
  const m = fakeMeta((c) => (c.path === "me" ? { body: { id: "1" } } : c.path === "bad" ? { status: 400, body: { error: { message: "Invalid OAuth access token", code: 190 } } }
    : c.path === "down" ? { status: 503, body: {} } : new TypeError("fetch failed")));
  assert.deepEqual(await graph(CFG, "me", { token: "tok", fetchImpl: m.fetchImpl }), { id: "1" });
  assert.equal(m.calls[0].q.access_token, "tok");
  assert.equal(m.calls[0].q.appsecret_proof, appSecretProof("tok", CFG.appSecret));
  await assert.rejects(graph(CFG, "bad", { token: "tok", fetchImpl: m.fetchImpl }), (e) => e.kind === "auth" && e.code === 190);
  await assert.rejects(graph(CFG, "down", { fetchImpl: m.fetchImpl }), (e) => e.kind === "retry");
  await assert.rejects(graph(CFG, "net", { fetchImpl: m.fetchImpl }), (e) => e.kind === "retry");
  const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
  await assert.rejects(graph(CFG, "me", { fetchImpl: async () => { throw abort; } }), (e) => e.kind === "retry" && e.message === "timeout");
});

test("the sign-in code becomes a long-lived token, or the short one if the exchange fails", async () => {
  let longOk = true;
  const m = fakeMeta((c) => {
    if (c.path !== "oauth/access_token") return null;
    if (c.q.code) return { body: { access_token: "SHORT" } };
    return longOk ? { body: { access_token: "LONG" } } : { status: 400, body: { error: { message: "x", code: 1 } } };
  });
  assert.equal(await exchangeCode(CFG, { code: "abc", redirectUri: "https://app.example.test/api/meta/callback", fetchImpl: m.fetchImpl }), "LONG");
  assert.equal(m.calls[0].q.redirect_uri, "https://app.example.test/api/meta/callback");
  assert.equal(m.calls[1].q.grant_type, "fb_exchange_token");
  longOk = false;
  assert.equal(await exchangeCode(CFG, { code: "abc", redirectUri: "x", fetchImpl: m.fetchImpl }), "SHORT");
  const none = fakeMeta(() => ({ body: {} }));
  await assert.rejects(exchangeCode(CFG, { code: "abc", redirectUri: "x", fetchImpl: none.fetchImpl }), (e) => e.kind === "auth");
});

test("the person's pages, each with its own token; anything malformed is left out", async () => {
  const m = fakeMeta((c) => (c.path === "me/accounts" ? { body: { data: [
    { id: "111", name: " Solar Sud ", access_token: "P1" }, { id: "222", name: "", access_token: "P2" }, { id: "x", access_token: "P3" }, { id: "333" },
  ] } } : null));
  assert.deepEqual(await listPages(CFG, "USER", { fetchImpl: m.fetchImpl }), [
    { id: "111", name: "Solar Sud", token: "P1" }, { id: "222", name: "222", token: "P2" },
  ]);
});

test("connecting a page subscribes it and stores its token sealed; another workspace's page is refused", async () => {
  const db = fakeDb();
  const m = fakeMeta((c) => (c.path === "111/subscribed_apps" && c.method === "POST" ? { body: { success: true } } : null));
  const page = { id: "111", name: "Solar Sud", token: "PAGE-TOKEN" };
  const r = await connectPage(db, CFG, { companyId: CO, userId: "u1", page, key: KEY, fetchImpl: m.fetchImpl, now: new Date(T0) });
  assert.deepEqual(r, { ok: true });
  assert.equal(m.calls[0].q.subscribed_fields, "leadgen");
  const row = db.tables.meta_pages[0];
  assert.equal(row.company_id, CO);
  assert.doesNotMatch(row.token_enc, /PAGE-TOKEN/, "never stored in the clear");
  assert.equal(open(row.token_enc, KEY).t, "PAGE-TOKEN");

  const again = await connectPage(db, CFG, { companyId: CO, userId: "u2", page: { ...page, token: "NEW" }, key: KEY, fetchImpl: m.fetchImpl });
  assert.deepEqual(again, { ok: true }, "the same workspace renews it");
  assert.equal(db.tables.meta_pages.length, 1);
  assert.equal(open(db.tables.meta_pages[0].token_enc, KEY).t, "NEW");

  const before = m.calls.length;
  assert.deepEqual(await connectPage(db, CFG, { companyId: OTHER_CO, userId: "u9", page, key: KEY, fetchImpl: m.fetchImpl }), { ok: false, error: "taken" });
  assert.equal(m.calls.length, before, "Meta is not even asked");
  assert.equal(db.tables.meta_pages[0].company_id, CO);
});

test("a page Meta will not subscribe is not stored; no tables yet says so", async () => {
  const db = fakeDb();
  const no = fakeMeta(() => ({ status: 400, body: { error: { message: "(#200) Permissions error", code: 200 } } }));
  assert.deepEqual(await connectPage(db, CFG, { companyId: CO, page: { id: "111", name: "S", token: "T" }, key: KEY, fetchImpl: no.fetchImpl }), { ok: false, error: "failed" });
  assert.equal(db.tables.meta_pages.length, 0);
  const bare = fakeDb({ tables: [] });
  assert.deepEqual(await connectPage(bare, CFG, { companyId: CO, page: { id: "111", name: "S", token: "T" }, key: KEY, fetchImpl: no.fetchImpl }), { ok: false, error: "needs_db" });
});

test("disconnecting takes the subscription back and deletes the token, even when Meta no longer answers", async () => {
  const db = fakeDb();
  connected(db);
  connected(db, { pageId: "222", companyId: OTHER_CO });
  const m = fakeMeta((c) => (c.method === "DELETE" ? { body: { success: true } } : null));
  assert.deepEqual(await disconnectPage(db, CFG, { companyId: CO, pageId: "222", key: KEY, fetchImpl: m.fetchImpl }), { ok: false, error: "not_found" }, "never another workspace's");
  assert.deepEqual(await disconnectPage(db, CFG, { companyId: CO, pageId: "111", key: KEY, fetchImpl: m.fetchImpl }), { ok: true });
  assert.equal(m.calls[0].path, "111/subscribed_apps");
  assert.equal(m.calls[0].q.access_token, "PAGE-TOKEN");
  assert.deepEqual(db.tables.meta_pages.map((p) => p.page_id), ["222"]);

  connected(db);
  const down = fakeMeta(() => new TypeError("fetch failed"));
  assert.deepEqual(await disconnectPage(db, CFG, { companyId: CO, pageId: "111", key: KEY, fetchImpl: down.fetchImpl }), { ok: true });
  assert.deepEqual(db.tables.meta_pages.map((p) => p.page_id), ["222"]);
});

test("the choose-a-page cookie opens only for the same person and workspace, for 15 minutes", () => {
  const raw = sealPick({ userId: "u1", companyId: CO, token: "USER", nowMs: T0 }, KEY);
  assert.doesNotMatch(raw, /USER/);
  assert.equal(openPick(raw, { userId: "u1", companyId: CO, nowMs: T0 + 60_000 }, KEY), "USER");
  assert.equal(openPick(raw, { userId: "u2", companyId: CO, nowMs: T0 }, KEY), null);
  assert.equal(openPick(raw, { userId: "u1", companyId: OTHER_CO, nowMs: T0 }, KEY), null);
  assert.equal(openPick(raw, { userId: "u1", companyId: CO, nowMs: T0 + 16 * 60_000 }, KEY), null);
  assert.equal(openPick("v1.x.y.z", { userId: "u1", companyId: CO, nowMs: T0 }, KEY), null);
  assert.equal(openPick(raw, { userId: "u1", companyId: CO, nowMs: T0 }, crypto.randomBytes(32)), null);
});

test("a new lead is read with the page's token and saved once, with its channel", async () => {
  const db = fakeDb();
  connected(db);
  const m = fakeMeta((c) => (c.path === "900" ? { body: LEAD } : null));
  const cap = captureStub();
  const ev = [{ leadgenId: "900", pageId: "111" }];
  const r = await handleLeadgen(db, ev, { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(r, { retry: false, results: [{ leadgenId: "900", status: "saved" }] });
  assert.equal(m.calls[0].q.access_token, "PAGE-TOKEN");
  assert.match(m.calls[0].q.fields, /field_data/);
  assert.deepEqual(cap.calls[0], {
    companyId: CO, name: "Ana Rusu", phone: "+37369000000", email: "", address: "", message: "factura: 1200", via: "instagram", channel: "instagram",
  });
  const row = db.tables.meta_lead_events[0];
  assert.equal(row.status, "saved");
  assert.equal(row.company_id, CO);
  assert.equal(row.lead_id, "L1");
  assert.equal(db.tables.meta_pages[0].last_lead_at, new Date(T0).toISOString());

  const again = await handleLeadgen(db, ev, { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 + 1000 });
  assert.deepEqual(again.results, [{ leadgenId: "900", status: "duplicate" }]);
  assert.equal(cap.calls.length, 1, "Meta delivering it again never makes a second lead");
});

test("a lead another delivery is saving right now is left to it; one stopped half-way long ago is taken up", async () => {
  const db = fakeDb();
  connected(db);
  const m = fakeMeta((c) => (c.path === "900" ? { body: LEAD } : null));
  const cap = captureStub();
  db.tables.meta_lead_events.push({ leadgen_id: "900", page_id: "111", status: "working", updated_at: new Date(T0 - 5000).toISOString() });
  const busy = await handleLeadgen(db, [{ leadgenId: "900", pageId: "111" }], { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(busy.results, [{ leadgenId: "900", status: "duplicate" }]);
  assert.equal(cap.calls.length, 0);
  const later = await handleLeadgen(db, [{ leadgenId: "900", pageId: "111" }], { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 + STALE_MS + 1000 });
  assert.deepEqual(later.results, [{ leadgenId: "900", status: "saved" }]);
  assert.equal(cap.calls.length, 1);
});

test("a lead for a page no workspace has connected is recorded and left alone", async () => {
  const db = fakeDb();
  const m = fakeMeta(() => null);
  const cap = captureStub();
  const r = await handleLeadgen(db, [{ leadgenId: "900", pageId: "999" }], { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(r, { retry: false, results: [{ leadgenId: "900", status: "unknown_page" }] });
  assert.equal(m.calls.length, 0);
  assert.equal(cap.calls.length, 0);
  assert.equal(db.tables.meta_lead_events[0].status, "unknown_page");
});

test("when Meta takes the access back the page is marked for reconnecting and the lead is saved after it", async () => {
  const db = fakeDb();
  connected(db, { token: "OLD" });
  const m = fakeMeta((c) => (c.path !== "900" ? null : c.q.access_token === "OLD"
    ? { status: 400, body: { error: { message: "Error validating access token: The session has been invalidated", code: 190 } } }
    : { body: LEAD }));
  const cap = captureStub();
  const r = await handleLeadgen(db, [{ leadgenId: "900", pageId: "111" }], { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(r, { retry: false, results: [{ leadgenId: "900", status: "kept" }] }, "Meta's own retries would not help: no error answer");
  assert.equal(cap.calls.length, 0);
  assert.equal(db.tables.meta_pages[0].broken_at, new Date(T0).toISOString());
  assert.match(db.tables.meta_pages[0].broken_reason, /invalidated/);
  assert.equal(db.tables.meta_lead_events[0].status, "failed");

  // the installer connects the page again (a new token), and what it missed is read
  const sub = fakeMeta((c) => (c.method === "POST" ? { body: { success: true } } : null));
  await connectPage(db, CFG, { companyId: CO, userId: "u1", page: { id: "111", name: "Solar Sud", token: "NEW" }, key: KEY, fetchImpl: sub.fetchImpl, now: new Date(T0 + 3600_000) });
  assert.equal(db.tables.meta_pages[0].broken_at, null);
  const up = await catchUpPage(db, CFG, { pageId: "111", key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 + 3600_000 });
  assert.deepEqual(up.results, [{ leadgenId: "900", status: "saved" }]);
  assert.equal(cap.calls.length, 1);
  assert.equal(db.tables.meta_lead_events[0].status, "saved");
  assert.deepEqual((await catchUpPage(db, CFG, { pageId: "111", key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture })).results, [], "nothing twice");
});

test("Meta or the database down for a moment: the answer asks Meta to deliver again, and the next delivery saves it", async () => {
  const db = fakeDb();
  connected(db);
  let up = false;
  const m = fakeMeta((c) => (c.path === "900" ? (up ? { body: LEAD } : { status: 500, body: { error: { message: "An unexpected error has occurred", code: 2 } } }) : null));
  const cap = captureStub();
  const ev = [{ leadgenId: "900", pageId: "111" }];
  const r = await handleLeadgen(db, ev, { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(r, { retry: true, results: [{ leadgenId: "900", status: "failed" }] });
  up = true;
  const r2 = await handleLeadgen(db, ev, { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 + 1000 });
  assert.deepEqual(r2, { retry: false, results: [{ leadgenId: "900", status: "saved" }] });

  const db2 = fakeDb();
  connected(db2);
  for (const opts of [{ fail: true }, { throws: true }]) {
    const c2 = captureStub(opts);
    const r3 = await handleLeadgen(db2, [{ leadgenId: "901", pageId: "111" }], { cfg: CFG, key: KEY, fetchImpl: fakeMeta(() => ({ body: LEAD })).fetchImpl, capture: c2.capture, clock: () => T0 });
    assert.deepEqual(r3, { retry: true, results: [{ leadgenId: "901", status: "failed" }] }, JSON.stringify(opts));
  }
  const dbDown = fakeDb({ before: (st) => (st.table === "meta_lead_events" && st.op === "insert" ? { data: null, error: { code: "08006", message: "connection failure" } } : null) });
  const r4 = await handleLeadgen(dbDown, ev, { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(r4, { retry: true, results: [{ leadgenId: "900", status: "failed" }] });
});

test("an API without the platform field still reads the lead, as Facebook", async () => {
  const db = fakeDb();
  connected(db);
  const m = fakeMeta((c) => (c.path !== "900" ? null : /platform/.test(c.q.fields)
    ? { status: 400, body: { error: { message: "(#100) Tried accessing nonexisting field (platform)", code: 100 } } }
    : { body: { ...LEAD, platform: undefined } }));
  const cap = captureStub();
  const r = await handleLeadgen(db, [{ leadgenId: "900", pageId: "111" }], { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(r.results, [{ leadgenId: "900", status: "saved" }]);
  assert.equal(cap.calls[0].channel, "facebook");
  assert.equal(m.calls.length, 2);
});

test("a delivery stops saving when its time is up and asks for the rest again; no tables yet asks for nothing", async () => {
  const db = fakeDb();
  connected(db);
  const m = fakeMeta(() => ({ body: LEAD }));
  const cap = captureStub();
  let t = T0;
  const clock = () => (t += 4000);
  const ev = ["900", "901", "902", "903", "904"].map((id) => ({ leadgenId: id, pageId: "111" }));
  const r = await handleLeadgen(db, ev, { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock, budgetMs: 15000 });
  assert.equal(r.retry, true);
  assert.ok(r.results.some((x) => x.status === "later"));
  assert.ok(r.results.some((x) => x.status === "saved"));
  const bare = fakeDb({ tables: [] });
  const r2 = await handleLeadgen(bare, ev.slice(0, 1), { cfg: CFG, key: KEY, fetchImpl: m.fetchImpl, capture: cap.capture, clock: () => T0 });
  assert.deepEqual(r2, { retry: false, results: [{ leadgenId: "900", status: "needs_db" }] });
});

test("the dashboard learns which of the workspace's pages need connecting again, and nothing before the update", async () => {
  const db = fakeDb();
  connected(db);
  connected(db, { pageId: "102" });
  connected(db, { pageId: "201", companyId: OTHER_CO });
  db.tables.meta_pages[1].broken_at = new Date(T0).toISOString();
  db.tables.meta_pages[2].broken_at = new Date(T0).toISOString();
  assert.deepEqual(await brokenPages(db, CO), [{ id: "102", name: "Solar Sud", since: new Date(T0).toISOString() }]);
  assert.deepEqual(await brokenPages(db, null), []);
  assert.deepEqual(await brokenPages(fakeDb({ tables: [] }), CO), []);
});

test("Facebook sends the installer back to one fixed address", () => {
  assert.equal(metaRedirectUri({ NEXT_PUBLIC_APP_URL: "https://app.example.test/" }), "https://app.example.test/api/meta/callback");
  assert.equal(metaRedirectUri({}), "https://app.voltmira.com/api/meta/callback");
});
