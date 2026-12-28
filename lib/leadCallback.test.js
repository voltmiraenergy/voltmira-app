import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, cleanCallbackDay, callbackOf, callbackState } from "./leadCallback.js";
import { buildMoves } from "./dashboardMoves.js";
import { leadWorkflow } from "./workflow.js";
import { readFileSync } from "node:fs";

// runAction.js imports the server actions (Next only), so its RUNNABLE list is read as text
const runSrc = readFileSync(new URL("../app/(app)/dashboard/runAction.js", import.meta.url), "utf8");
const RUNNABLE = new Set((/RUNNABLE = new Set\(\[([^\]]*)\]/.exec(runSrc)?.[1] || "").match(/"[a-z_]+"/g).map((s) => s.slice(1, -1)));

const TODAY = "2026-12-22";

test("days add across months and years", () => {
  assert.equal(addDays(TODAY, 1), "2026-12-23");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("a call-back day is a real calendar day in a sane range, null clears it, anything else is refused", () => {
  assert.equal(cleanCallbackDay("2026-12-23", TODAY), "2026-12-23");
  assert.equal(cleanCallbackDay("2026-12-23T10:00:00Z", TODAY), "2026-12-23");
  assert.equal(cleanCallbackDay("", TODAY), null);
  assert.equal(cleanCallbackDay(null, TODAY), null);
  assert.equal(cleanCallbackDay(undefined, TODAY), null);
  assert.equal(cleanCallbackDay("2026-02-31", TODAY), undefined);
  assert.equal(cleanCallbackDay("tomorrow", TODAY), undefined);
  assert.equal(cleanCallbackDay("1999-01-01", TODAY), undefined);
  assert.equal(cleanCallbackDay("2030-01-01", TODAY), undefined);
});

test("the state of a call-back against today", () => {
  assert.equal(callbackState(null, TODAY), null);
  assert.equal(callbackState(TODAY, TODAY), "due");
  assert.equal(callbackState("2026-12-20", TODAY), "late");
  assert.equal(callbackState("2026-12-24", TODAY), "planned");
  assert.equal(callbackOf({ callback_on: "2026-12-24" }), "2026-12-24");
  assert.equal(callbackOf({ callback_on: null }), null);
  assert.equal(callbackOf({}), null);
});

// ---- the dashboard's to-do list
const NOW = Date.parse("2026-12-22T09:00:00Z");
const f = {
  tr: (k, v) => (v ? `${k}${JSON.stringify(v)}` : k),
  when: (iso) => `when(${iso.slice(0, 10)})`,
  dur: (n) => `${n} days`,
  date: (iso) => iso.slice(0, 10),
  month: (d) => d.toISOString().slice(0, 7),
  step: (k) => k,
  channel: (l) => l.channel || "other",
  visit: (iso) => iso,
  day: (iso) => String(iso).slice(0, 10),
};
const run = (leads) => buildMoves({ leads, now: NOW, todayKey: TODAY, f });
const L = (o) => ({ id: "l1", name: "Ana", phone: "+37369000000", status: "new", created_at: "2026-12-10T08:00:00Z", ...o });

test("a call-back due today is a to-do row with a call, 'mark called' and 'move to tomorrow'", () => {
  const [m, ...rest] = run([L({ callback_on: TODAY })]);
  assert.equal(rest.length, 0, "one row for the lead, not a second 'new lead' row");
  assert.equal(m.kind, "callback");
  assert.equal(m.group, "talk");
  assert.equal(m.reason, "ot:mv_callback");
  assert.ok(m.score >= 80, "high enough to count as urgent");
  const types = m.actions.map((a) => a.type);
  assert.deepEqual(types.filter((x) => x !== "wa"), ["tel", "lead_callback_done", "lead_callback"]);
  assert.equal(m.actions.find((a) => a.type === "lead_callback").day, "2026-12-23");
  for (const a of m.actions.filter((x) => x.type.startsWith("lead_callback"))) assert.ok(RUNNABLE.has(a.type), a.type);
});

test("a late call-back names its day and ranks above one due today", () => {
  const moves = run([L({ id: "a", callback_on: "2026-12-19" }), L({ id: "b", callback_on: TODAY })]);
  assert.equal(moves[0].key, "callback:a");
  assert.match(moves[0].reason, /^ot:mv_callback_late/);
  assert.match(moves[0].reason, /2026-12-19/);
});

test("a call-back planned for later keeps a new lead off the list until its day", () => {
  assert.equal(run([L({ callback_on: "2026-12-27" })]).length, 0);
  // without one, the same lead is a 'not contacted yet' row
  assert.equal(run([L({})])[0].kind, "lead");
});

test("a contacted lead with a due call-back is listed; converted and archived ones never", () => {
  assert.equal(run([L({ status: "contacted", callback_on: TODAY })])[0].kind, "callback");
  assert.equal(run([L({ status: "converted", callback_on: TODAY })]).length, 0);
  assert.equal(run([L({ status: "archived", callback_on: TODAY })]).length, 0);
});

test("a site visit booked for today answers the call-back on the same lead: one row, the visit", () => {
  assert.deepEqual(run([L({ callback_on: TODAY, visit_at: "2026-12-22T13:00:00Z" })]).map((m) => m.kind), ["visit"]);
  assert.equal(run([L({ callback_on: TODAY, visit_at: "2026-12-29T13:00:00Z" })]).length, 0, "and one next week quiets it until then");
});

test("the planned line: a lead waiting for a planned call-back is not stuck", () => {
  const old = L({ created_at: "2026-12-01T08:00:00Z" });
  assert.equal(leadWorkflow({ lead: old, now: NOW }).stuck, true, "a new lead nobody called for three weeks is stuck");
  assert.equal(leadWorkflow({ lead: { ...old, callback_on: "2026-12-28" }, now: NOW }).stuck, false);
  assert.equal(leadWorkflow({ lead: { ...old, callback_on: "2026-12-20" }, now: NOW }).stuck, true, "a missed call-back is still stuck");
});
