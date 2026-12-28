import test from "node:test";
import assert from "node:assert/strict";
import { callbackDays, cleanStep, finds, following, kindOf, orderContacts, readNote, searchKey, visitSlots, waited, billOf } from "./contacts.js";
import { buildMoves } from "./dashboardMoves.js";
import { fmtTime, mdDayKey } from "./tz.js";

const NOW = Date.parse("2026-12-28T06:00:00Z"), TODAY = "2026-12-28", at = { now: NOW, todayKey: TODAY };
const f = { tr: (k) => k, when: String, dur: String, day: mdDayKey, visit: String, date: String, channel: () => "", via: () => "" };
const L = (id, more = {}) => ({ id, name: "Client " + id, status: "new", source: "widget", created_at: "2026-12-26T06:00:00Z", ...more });
const order = (leads) => orderContacts(leads, buildMoves({ leads: leads.filter((l) => !l.project_id), now: NOW, todayKey: TODAY, f }), at);

test("those who wait come first, in the dashboard's order; then visits, call-backs, answered ones, offers", () => {
  const rows = order([
    L("offer", { status: "converted", project_id: "p" }), L("done", { status: "contacted" }), L("old", { status: "archived" }),
    L("again", { status: "contacted", callback_on: "2027-01-04" }), L("tomorrow", { status: "contacted", visit_at: "2026-12-29T08:00:00Z" }),
    L("new"), L("hot", { hot: true }), L("visited", { status: "contacted", visit_at: "2026-12-26T09:00:00Z" }),
    L("today", { visit_at: "2026-12-28T09:00:00Z" }), L("call", { status: "contacted", callback_on: TODAY }),
    L("asked", { project_id: "p", source: "proposal", hot: true, created_at: "2026-12-28T05:00:00Z" }),
  ]);
  assert.deepEqual(rows.map((r) => r.lead.id), ["today", "asked", "call", "hot", "visited", "new", "tomorrow", "again", "done", "offer", "old"]);
  assert.deepEqual(rows.map((r) => r.kind), ["today", "asked", "call", "new", "visited", "new", "visit", "again", "done", "offer", "archived"]);
});

test("a request from an offer's page waits until it is answered, then the contact is one with an offer", () => {
  assert.equal(kindOf(L("a", { project_id: "p", source: "proposal" }), null, at), "asked");
  assert.equal(kindOf(L("a", { project_id: "p", source: "proposal", status: "contacted" }), null, at), "offer");
  assert.equal(kindOf(L("a", { project_id: "p", source: "widget" }), null, at), "offer");
});

test("the wait: minutes, hours, days, and when it turns into a warning", () => {
  const ago = (h) => waited(new Date(NOW - h * 36e5).toISOString(), NOW);
  assert.deepEqual(ago(0.5), { n: 30, unit: "minute", tier: "" });
  assert.deepEqual(ago(5), { n: 5, unit: "hour", tier: "" });
  assert.deepEqual(ago(30), { n: 1, unit: "day", tier: "warn" });
  assert.deepEqual(ago(72), { n: 3, unit: "day", tier: "late" });
});

test("visit times skip Sunday and keep two hours from the visits already booked", () => {
  const when = (list) => list.map((x) => `${mdDayKey(x)} ${fmtTime(x, "ro-RO")}`);
  assert.deepEqual(when(visitSlots(["2026-12-29T08:00:00Z"], TODAY)), ["2026-12-29 14:00", "2026-12-30 10:00", "2026-12-31 10:00"]);
  assert.deepEqual(when(visitSlots([], "2027-01-01")).map((x) => x.slice(0, 10)), ["2027-01-02", "2027-01-04", "2027-01-05"]);
});

test("call-back days: the next two working days, then a Monday, never twice", () => {
  assert.deepEqual(callbackDays(TODAY), ["2026-12-29", "2026-12-30", "2027-01-04"]);
  assert.deepEqual(callbackDays("2027-01-01"), ["2027-01-02", "2027-01-04", "2027-01-11"]);
});

test("the search: no diacritics, words in any order, a number however it is typed", () => {
  const k = searchKey({ name: "Mihai Roșca", phone: "+373 79 908 441", mail: "m@example.com", note: "încărcător EV", addr: "Ialoveni" });
  for (const q of ["rosca", "ROȘCA mihai", "079908441", "79 908", "+37379908441", "incarcator", "ialoveni", ""]) assert.ok(finds(k, q), q);
  for (const q of ["popa", "123456", "mihai popa"]) assert.ok(!finds(k, q), q);
});

test("the next one goes round the list, and there is none after the only one", () => {
  const w = [{ id: "a" }, { id: "b" }];
  assert.equal(following(w, "b").id, "a");
  assert.equal(following(w, "gone").id, "a");
  assert.equal(following([{ id: "a" }], "a"), null);
  assert.equal(following([], "a"), null);
});

test("the site form's line is read back into fields, and their own words stay", () => {
  const read = (n, address = "") => readNote(n, { source: "widget", address });
  assert.deepEqual(read("Phone: +373 60 111 222, ~900/mo bill, Estimate shown: 5 kW, 99,500, ~7.4y payback, Vreau și baterie, urgent, Str. Florilor 2, Orhei", "Str. Florilor 2, Orhei"),
    { note: "Vreau și baterie, urgent", head: "Phone: +373 60 111 222, ~900/mo bill, Estimate shown: 5 kW, 99,500, ~7.4y payback, ", bill: "900", estimate: { kw: 5, cost: 99500, years: 7.4 } });
  assert.deepEqual(read("Estimate shown: 5.5 kW, Vreau repede"), { note: "Vreau repede", head: "Estimate shown: 5.5 kW, ", bill: "", estimate: { kw: 5.5, cost: null, years: null } });
  assert.deepEqual(read("Phone: 069, Requested an estimate"), { note: "", head: "Phone: 069, Requested an estimate", bill: "", estimate: null });
  assert.equal(read("Vrea o ofertă, sună seara").note, "Vrea o ofertă, sună seara");
  assert.equal(readNote("Phone: 1, x", { source: "manual" }).note, "Phone: 1, x");
});

test("a step takes a status, a visit and a day, and nothing that is not one", () => {
  assert.deepEqual(cleanStep({ status: "contacted", visit_at: "2026-12-29T08:00:00Z", callback_on: null, name: "x" }, TODAY),
    { status: "contacted", visit_at: "2026-12-29T08:00:00.000Z", callback_on: null });
  assert.deepEqual(cleanStep({ status: "won", visit_at: "soon", callback_on: "2026-02-31" }, TODAY), {});
});

test("the bill a visitor typed is read as they meant it, or left as typed", () => {
  for (const [typed, n] of [["1400", 1400], ["1 400", 1400], ["1\u00a0400 lei", 1400], ["1,400", 1400], ["1.400", 1400], ["850,50", 850.5], ["850.5 MDL", 850.5], ["1.900,50", 1900.5], ["12,450", 12450], ["1000-1200", 0], ["nu știu", 0], ["", 0], [null, 0]]) assert.equal(billOf(typed), n, String(typed));
  // the site form keeps it in the note, in the visitor's own writing
  assert.equal(readNote("Phone: +373 69 1, ~1 400/mo bill, Requested an estimate", { source: "widget" }).bill, "1 400");
  assert.equal(readNote("~1,900/mo bill, Vreau panouri", { source: "widget" }).bill, "1,900");
});
