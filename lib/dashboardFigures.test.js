// lib/dashboardFigures.test.js — what the dashboard works out: signing days, contracts by month, what is owed, the next
// seven days and the board of clients (2026-12-26).
import { test } from "node:test";
import assert from "node:assert/strict";
import { signedDay, signedLog, signedMonths, owedNow, invoicesToChase, weekAhead, installBooked, columnOf, clientBoard, COLUMNS } from "./dashboardFigures.js";
import { workflowsFor } from "./workflow.js";

const NOW = Date.parse("2026-12-26T09:00:00Z");   // 11:00 in Chișinău
const TODAY = "2026-12-26";
const ID = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const inH = (h) => new Date(NOW + h * 36e5).toISOString();
const ago = (d) => new Date(NOW - d * 864e5).toISOString();

test("the signing day comes from the record that knows it best, and never from the last edit", () => {
  const p = { status: "won", won_at: "2026-10-05T10:00:00Z", updated_at: "2026-12-20T10:00:00Z" };
  const stage = { trigger: "signed", status: "issued", issued_at: "2026-10-03T10:00:00Z" };
  assert.equal(signedDay(p, { acceptedAt: "2026-10-01T10:00:00Z", stages: [stage], loggedAt: "2026-10-09T10:00:00Z" }), "2026-10-01");
  assert.equal(signedDay(p, { stages: [stage] }), "2026-10-03");
  assert.equal(signedDay(p, { stages: [{ ...stage, status: "void" }] }), "2026-10-05", "a cancelled invoice says nothing");
  assert.equal(signedDay({ ...p, won_at: null }, { loggedAt: "2026-10-09T10:00:00Z" }), "2026-10-09");
  assert.equal(signedDay({ ...p, won_at: null }), null);
  assert.equal(signedDay({ ...p, status: "sent" }, { acceptedAt: "2026-10-01T10:00:00Z" }), null, "not signed, no day");
  // just after midnight in Chișinău is still the day before in London: the installer's own calendar decides
  assert.equal(signedDay({ status: "won", won_at: "2026-10-31T22:30:00Z" }), "2026-11-01");
});

test("the activity log gives the day of an older job, its latest signing", () => {
  const log = signedLog([
    { link: `/projects/${ID(1)}`, created_at: "2026-07-01T10:00:00Z" },
    { link: `/projects/${ID(1)}`, created_at: "2026-08-02T10:00:00Z" },
    { link: `/projects/${ID(2)}/billing`, created_at: "2026-08-03T10:00:00Z" },
    { link: "", created_at: "2026-08-04T10:00:00Z" },
    { link: "/leads", created_at: "2026-08-05T10:00:00Z" },
  ]);
  assert.deepEqual([...log], [[ID(1), "2026-08-02T10:00:00Z"], [ID(2), "2026-08-03T10:00:00Z"]]);
  assert.equal(signedLog(null).size, 0);
});

test("contracts fall in their own month; what is older or has no day is not drawn, and the undated are counted", () => {
  const r = signedMonths([
    { day: "2026-12-03", eur: 1000 }, { day: "2026-12-26", eur: 500 }, { day: "2026-10-31", eur: 700 },
    { day: "2026-06-30", eur: 9000 }, { day: null, eur: 4000 },
  ], TODAY);
  assert.deepEqual(r.months.map((m) => m.month), ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(r.months.map((m) => [m.n, m.eur]), [[0, 0], [0, 0], [0, 0], [1, 700], [0, 0], [2, 1500]]);
  assert.equal(r.any, true);
  assert.equal(r.undated, 1);
  // the window crosses the new year
  assert.deepEqual(signedMonths([], "2027-02-03").months.map((m) => m.month), ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
  assert.equal(signedMonths([], TODAY).any, false);
});

const M = (o) => ({ id: "m1", project_id: ID(1), status: "issued", amount_minor: 100_00, paid_minor: 0, currency: "MDL", due_on: "2026-12-30", invoice_no: "PF-2026-0001", pay_token: "tok", trigger: "signed", seq: 1, ...o });
const toEur = (minor, cur) => (cur === "MDL" ? minor / 100 / 20 : minor / 100);

test("what is owed counts issued invoices only, the part still unpaid, and says how many are late", () => {
  const r = owedNow([
    M({}), M({ id: "m2", due_on: "2026-12-20", amount_minor: 200_00, paid_minor: 50_00 }),
    M({ id: "m3", status: "planned" }), M({ id: "m4", status: "paid", paid_minor: 100_00 }), M({ id: "m5", status: "void" }),
    M({ id: "m6", currency: "EUR", amount_minor: 10_00 }),
  ], TODAY, toEur);
  assert.deepEqual(r, { n: 3, eur: 5 + 7.5 + 10, late: 1 });
});

test("one invoice to chase per job: a proof waiting for a yes, else the one late the longest", () => {
  const rows = [
    M({ id: "a", due_on: "2026-12-21" }), M({ id: "b", due_on: "2026-12-10" }),
    M({ id: "c", project_id: ID(2), due_on: "2026-12-30" }),
    M({ id: "d", project_id: ID(3), due_on: "2026-12-30", proof_at: ago(1) }), M({ id: "e", project_id: ID(3), due_on: "2026-12-01" }),
  ];
  const x = invoicesToChase(rows, TODAY);
  assert.equal(x.get(ID(1)).id, "b");
  assert.equal(x.get(ID(1)).late, 16);
  assert.equal(x.has(ID(2)), false, "not due yet, nothing to chase");
  assert.equal(x.get(ID(3)).id, "d");
  assert.equal(x.get(ID(3)).proof, true);
  assert.equal(x.get(ID(3)).late, 0);
});

test("the next seven days hold visits, crews, invoices falling due and promised calls, the hours first", () => {
  const P1 = { id: ID(1), status: "won", title: "Casa Rusu" }, P2 = { id: ID(2), status: "sent", next_follow_up: "2026-12-28" };
  const w = weekAhead({
    leads: [
      { id: "l1", status: "contacted", visit_at: inH(3) },
      { id: "l2", status: "new", visit_at: inH(-5) },            // been and gone
      { id: "l3", status: "archived", visit_at: inH(4) },
      { id: "l4", status: "contacted", callback_on: "2026-12-27" },
      { id: "l5", status: "contacted", callback_on: TODAY },      // today's promise is a to-do
    ],
    visits: [
      { project_id: ID(1), kind: "install", starts_at: inH(-2), ends_at: inH(5) },       // under way
      { project_id: ID(1), kind: "service", starts_at: inH(-6), ends_at: inH(-4) },      // over
      { project_id: ID(9), kind: "install", starts_at: inH(24), ends_at: inH(28) },      // a job this person does not see
      { project_id: ID(1), kind: "install", starts_at: inH(24 * 9), ends_at: inH(24 * 9 + 2) },
    ],
    stages: [M({ due_on: TODAY }), M({ id: "late", due_on: "2026-12-20" }), M({ id: "far", due_on: "2027-01-20" }), M({ id: "plan", status: "planned" })],
    projects: [P1, P2], todayKey: TODAY, now: NOW,
  });
  assert.deepEqual(w.days.map((d) => d.key), ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  assert.deepEqual(w.days[0].items.map((i) => i.kind), ["crew", "visit", "due"], "by the hour, then what only has a day");
  assert.deepEqual(w.days[1].items.map((i) => i.kind), ["call"]);
  assert.deepEqual(w.days[2].items.map((i) => i.kind), ["follow"]);
  assert.equal(w.n, 5);
  assert.equal(weekAhead({ todayKey: TODAY, now: NOW }).n, 0);
});

test("a visit late in the evening belongs to that day in Chișinău, not to London's", () => {
  const w = weekAhead({ leads: [{ id: "l", status: "new", visit_at: "2026-12-26T22:30:00Z" }], todayKey: TODAY, now: NOW });
  assert.equal(w.days[0].items.length, 0);
  assert.equal(w.days[1].items.length, 1);
});

test("an installation on a crew's calendar is known until it is over", () => {
  const s = installBooked([
    { project_id: "a", kind: "install", starts_at: inH(20), ends_at: inH(26) },
    { project_id: "b", kind: "install", starts_at: inH(-3), ends_at: inH(1) },
    { project_id: "c", kind: "install", starts_at: inH(-9), ends_at: inH(-1) },
    { project_id: "d", kind: "service", starts_at: inH(20), ends_at: inH(22) },
  ], NOW);
  assert.deepEqual([...s], ["a", "b"]);
});

test("every client stands in one column of the board, and lost offers in none", () => {
  const done = Object.fromEntries(["deposit", "permit", "order", "install", "grid", "commission"].map((s) => [s, "2026-08-01"]));
  const projects = [
    { id: ID(1), status: "draft", market: "MD", created_at: ago(9), updated_at: ago(9) },
    { id: ID(2), status: "sent", market: "MD", created_at: ago(5), updated_at: ago(5) },
    { id: ID(3), status: "won", market: "MD", updated_at: ago(2), install_progress: { deposit: "2026-12-20" } },
    { id: ID(4), status: "won", market: "MD", updated_at: ago(90), install_progress: done },
    { id: ID(5), status: "lost", market: "MD", updated_at: ago(3) },
    { id: ID(6), status: "won", market: "MD", updated_at: ago(2), install_progress: { deposit: "2026-12-01", gridFile: { stages: { applied: "2026-12-05" } } } },
  ];
  const leads = [{ id: "l1", status: "new", created_at: ago(5) }, { id: "l2", status: "contacted", created_at: ago(1) }, { id: "l3", status: "contacted", created_at: ago(1), visit_at: inH(30) }];
  const stats = new Map([[ID(2), { opens: 0, sentAt: ago(5) }]]);
  const wf = workflowsFor({ projects, stats, leads, readingsBy: new Set([ID(4)]), portfolios: [], recentOpens: new Map(), now: NOW, todayKey: TODAY });
  const board = clientBoard({ wf, projects: new Map(projects.map((p) => [p.id, p])), leads: new Map(leads.map((l) => [l.id, l])), health: new Map([[ID(4), { ratio: 0.97, attention: false }]]), todayKey: TODAY, now: NOW });
  assert.deepEqual(board.map((c) => c.id), COLUMNS);
  assert.deepEqual(board.map((c) => c.n), [3, 2, 2, 1]);
  assert.deepEqual(board[0].parts, { fresh: 1, contacted: 1, visit: 1 });
  assert.deepEqual(board[1].parts, { draft: 1, sent: 1 });
  assert.deepEqual(board[2].parts, { you: 1, operator: 1 });
  assert.deepEqual(board[3].parts, { fine: 1 });
  const at = board.find((c) => c.id === "jobs").rows.find((r) => r.id === ID(6));
  assert.equal(at.step, "permit");
  assert.equal(at.who, "operator");
  // the ones that have waited too long stand first
  assert.equal(board[0].rows[0].id, "l1");
  assert.equal(board[0].stuck, 1);
  assert.equal(columnOf({ kind: "project", lost: true }), null);
  assert.equal(board.flatMap((c) => c.rows).filter((r) => r.id === ID(5)).length, 0);
});

test("a system with an open request or a low year is the one to look at, never called stuck", () => {
  const p = { id: ID(4), status: "won", market: "MD", commissioned_at: "2026-05-01", updated_at: ago(90) };
  const wf = workflowsFor({ projects: [p], stats: new Map(), leads: [], readingsBy: new Set(), portfolios: [], recentOpens: new Map(), now: NOW, todayKey: TODAY });
  const at = (o) => clientBoard({ wf, projects: new Map([[p.id, p]]), leads: new Map(), todayKey: TODAY, now: NOW, ...o })[3];
  assert.deepEqual(at({}).parts, { noread: 1 });
  assert.deepEqual(at({ requests: new Set([p.id]) }).parts, { look: 1 });
  assert.deepEqual(at({ health: new Map([[p.id, { ratio: 0.7, attention: true }]]) }).parts, { look: 1 });
  assert.equal(at({ requests: new Set([p.id]) }).stuck, 0);
});
