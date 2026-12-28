import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMoves, flowStages, movesByGroup, GROUPS, LIVE_WINDOW_MIN } from "./dashboardMoves.js";
import { stockPicture } from "./stockFollow.js";

const NOW = Date.parse("2026-09-25T09:00:00Z");
const ago = (days) => new Date(NOW - days * 864e5).toISOString();
const agoMin = (m) => new Date(NOW - m * 6e4).toISOString();
const f = {
  tr: (k, v) => (v ? `${k}${JSON.stringify(v)}` : k),
  when: (iso) => `when(${iso.slice(0, 10)})`,
  dur: (n, unit = "day") => `${n} ${unit}`,
  date: (iso) => iso.slice(0, 10),
  day: (iso) => iso.slice(0, 10),
  visit: (iso) => `visit(${iso.slice(0, 16)})`,
  month: (d) => d.toISOString().slice(0, 7),
  step: (k) => `step:${k}`,
  doStep: (k) => `do:${k}`,
  grid: (k) => `grid:${k}`,
  channel: (l) => l.channel || "other",
  money: (minor, cur) => `${minor / 100} ${cur}`,
  request: (k) => `kind:${k}`,
};
const run = (over) => buildMoves({ now: NOW, todayKey: "2026-09-25", f, ...over });
const P = (o) => ({ id: "p1", title: "Casa Rusu", client_name: "Ion", status: "sent", updated_at: ago(1), install_progress: {}, ...o });

test("a client reading the proposal right now outranks everything, one row per quote", () => {
  const moves = run({
    projects: [P({})],
    stats: new Map([["p1", { opens: 4, lastOpen: agoMin(1), sentAt: ago(5) }]]),
    lastEvent: new Map([["p1", agoMin(1)]]),
  });
  assert.equal(moves.length, 1);
  assert.equal(moves[0].kind, "live");
  assert.equal(moves[0].group, "talk");
});

test("the live window closes after the heartbeat stops", () => {
  const moves = run({
    projects: [P({})],
    stats: new Map([["p1", { opens: 2, lastOpen: agoMin(LIVE_WINDOW_MIN + 3), sentAt: ago(5) }]]),
    lastEvent: new Map([["p1", agoMin(LIVE_WINDOW_MIN + 3)]]),
  });
  assert.equal(moves[0].kind, "hot");
});

test("a battery toggle changes the reason to a storage conversation", () => {
  const [m] = run({ projects: [P({})], stats: new Map([["p1", { opens: 3, lastOpen: ago(1), sentAt: ago(6), battToggles: 2 }]]) });
  assert.equal(m.kind, "hot");
  assert.match(m.reason, /^dt:mv_hot_batt/);
});

test("an unopened proposal is only flagged after three days", () => {
  assert.equal(run({ projects: [P({})], stats: new Map([["p1", { opens: 0, sentAt: ago(2) }]]) }).length, 0);
  const [m] = run({ projects: [P({})], stats: new Map([["p1", { opens: 0, sentAt: ago(4) }]]) });
  assert.equal(m.kind, "unopened");
});

test("a proposal that went quiet after being read is flagged", () => {
  const [m] = run({ projects: [P({})], stats: new Map([["p1", { opens: 2, lastOpen: ago(10), sentAt: ago(20) }]]) });
  assert.equal(m.kind, "quiet");
  assert.match(m.reason, /"dur":"10 day"/);
});

test("a follow-up date the installer set surfaces on the day, not before", () => {
  assert.equal(run({ projects: [P({ status: "draft", next_follow_up: "2026-09-26" })] }).length, 0);
  const [m] = run({ projects: [P({ status: "draft", next_follow_up: "2026-09-25", updated_at: ago(0) })] });
  assert.equal(m.kind, "followup");
});

test("a later day set on the offer holds everything back until then, except someone reading it right now", () => {
  const later = { next_follow_up: "2026-09-26" };
  const stats = (o) => new Map([["p1", o]]);
  assert.equal(run({ projects: [P(later)], stats: stats({ opens: 4, lastOpen: ago(0.5), sentAt: ago(6) }) }).length, 0, "read yesterday, called today");
  assert.equal(run({ projects: [P(later)], stats: stats({ opens: 0, sentAt: ago(9) }) }).length, 0, "sent again today");
  assert.equal(run({ projects: [P(later)], stats: stats({ opens: 2, lastOpen: ago(10), sentAt: ago(20) }) }).length, 0);
  assert.equal(run({ projects: [P({ ...later, status: "draft", updated_at: ago(9) })] }).length, 0);
  const [m] = run({ projects: [P(later)], stats: stats({ opens: 4, lastOpen: agoMin(1), sentAt: ago(6) }), lastEvent: new Map([["p1", agoMin(1)]]) });
  assert.equal(m.kind, "live");
});

test("an advance already invoiced is the client's turn: nothing to do for a week, then the row asks for the money", () => {
  assert.equal(run({ projects: [P({ status: "won", invoice_no: "STC-2026-0048" })] }).length, 0);
  const [m] = run({ projects: [P({ status: "won", invoice_no: "STC-2026-0048", updated_at: ago(8) })] });
  assert.equal(m.kind, "won_start");
  assert.equal(m.group, "jobs");
  assert.match(m.reason, /^dt:mv_start/);
  assert.deepEqual(m.actions[0], { type: "step", projectId: "p1", step: "deposit", label: "do:deposit" });
});

test("a job billed in stages follows its invoice's own due day, not the week", () => {
  const pay = (first) => ({ first, issued: [], next: null });
  const out = (p) => run({ projects: [P({ status: "won", updated_at: ago(20), ...p })] });
  assert.equal(out({ pay: pay({ id: "m1", status: "issued", paid: false }) }).length, 0, "issued and not late yet: the client's turn");
  // the plan has an advance and its invoice never went out
  const unsent = out({ pay: pay({ id: "m1", status: "planned", paid: false }) })[0];
  assert.match(unsent.reason, /^wf:mv_won_invoice/);
  assert.equal(unsent.actions[0].href, "/projects/p1#workflow");
  // the plan asks for no advance at all: never told to send one
  assert.match(out({ pay: pay(null) })[0].reason, /^dt:mv_start/);
});

test("a won job with no deposit invoice asks for the invoice first, the deposit tick stays one tap away", () => {
  const [m] = run({ projects: [P({ status: "won" })] });
  assert.equal(m.kind, "won_start");
  assert.equal(m.score, 72);
  assert.match(m.reason, /^wf:mv_won_invoice/);
  // the invoice chooser (30%, 50%, full) opens right on the row
  assert.deepEqual(m.actions[0], { type: "invoice", projectId: "p1", label: "wf:mv_act_invoice" });
  assert.equal(m.href, "/projects/p1#workflow", "a signed job opens on its seven steps");
  assert.equal(m.actions[1].type, "step");
  assert.equal(m.actions[1].step, "deposit");
});

test("opens in the last two days are named in the hot reason; the ranking does not change", () => {
  const stats = new Map([["p1", { opens: 6, lastOpen: ago(0.5), sentAt: ago(9) }]]);
  const [plain] = run({ projects: [P({})], stats });
  const [recent] = run({ projects: [P({})], stats, recentOpens: new Map([["p1", 4]]) });
  assert.equal(plain.kind, "hot");
  assert.equal(recent.kind, "hot");
  assert.equal(recent.score, plain.score);
  assert.match(plain.reason, /^dt:mv_hot\{"n":6/);
  assert.match(recent.reason, /^dt:mv_hot_recent\{"n":4/);
});

test("the button that rings the client is there only when there is a phone; without one the first button opens the offer", () => {
  const stats = new Map([["p1", { opens: 6, lastOpen: ago(0.5), sentAt: ago(9) }]]);
  const without = run({ projects: [P({})], stats })[0];
  assert.deepEqual(without.actions.map((a) => a.type), ["link", "won"]);
  assert.equal(without.actions[0].label, "dt:open_offer");
  assert.equal(without.sub, "Ion");
  const phones = new Map([["p1", "+373 69 111 222"]]);
  const withPhone = run({ projects: [P({})], stats, phones })[0];
  assert.deepEqual(withPhone.actions.map((a) => a.type), ["tel", "wa", "won", "link"]);
  assert.equal(withPhone.sub, "Ion, +373 69 111 222");
  for (const m of [without, withPhone]) assert.notEqual(m.actions[0].type, "won", "a signature is never the main button");
});

test("a Ukrainian job is built before its notice: after the deposit the next tick is the order, not the permit", () => {
  const ua = run({ projects: [P({ status: "won", market: "UA", title: "Будинок, Київ", invoice_no: "1", install_progress: { deposit: "2026-09-20" } })] });
  assert.equal(ua[0].kind, "install");
  assert.equal(ua[0].actions[0].step, "order");
  assert.equal(ua[0].actions[0].label, "do:order", "the job page's own words for the step");
  // Moldova: the grid file first. It is filled in on the job's page, then handed in, then the approval comes
  const md = run({ projects: [P({ status: "won", market: "MD", invoice_no: "1", install_progress: { deposit: "2026-09-20" } })] });
  assert.match(md[0].reason, /^dt:mv_step_wait\{"step":"step:permit","dur":"5 day"\}/);
  assert.deepEqual(md[0].actions.map((a) => a.type + ":" + (a.step || a.stage || a.href)), ["link:/projects/p1#workflow", "grid:applied", "step:permit"]);
});

test("a step the operator holds is not a to-do until its own time has run out", () => {
  const job = (applied) => P({ status: "won", market: "MD", invoice_no: "1", install_progress: { deposit: "2026-09-01", gridFile: { operator: "premier", stages: { applied } } } });
  assert.equal(run({ projects: [job("2026-09-22")] }).length, 0);
  assert.equal(run({ projects: [job("2026-09-10")] })[0].kind, "grid");
});

test("an installation on a crew's calendar is not nagged about: the week shows it", () => {
  const p = P({ status: "won", market: "MD", invoice_no: "1", invoiced_at: ago(3), install_progress: { deposit: "2026-09-01", permit: "2026-09-10", order: "2026-09-12" } });
  assert.equal(run({ projects: [p] })[0].actions[0].step, "install");
  assert.equal(run({ projects: [p], booked: new Set(["p1"]) }).length, 0);
});

// ---- money and requests (2026-12-26)
const INV = (o) => ({ id: "m1", no: "PF-7", due: "2026-09-20", late: 5, proof: false, token: "tok", owed: 1250000, currency: "MDL", amount_minor: 1250000, paid_minor: 0, ...o });

test("an invoice past its due day is a to-do with the sum, the call, the money received and the pay link", () => {
  const projects = [P({ status: "won", pay: { first: { status: "issued", paid: false }, issued: [{ invoice_no: "PF-7" }] }, updated_at: ago(12) })];
  const [m] = run({ projects, pay: new Map([["p1", INV({})]]), phones: new Map([["p1", "069111222"]]) });
  assert.equal(m.kind, "pay_late");
  assert.equal(m.group, "money");
  assert.equal(m.reason, 'dt:mv_pay_late{"no":"PF-7","dur":"5 day","sum":"12500 MDL"}');
  assert.deepEqual(m.actions.map((a) => a.type), ["tel", "received", "pay_link", "link"]);
  assert.deepEqual(m.actions[1].row, { id: "m1", invoice_no: "PF-7", amount_minor: 1250000, paid_minor: 0, currency: "MDL" });
});

test("a proof of payment is checked first, then recorded; it comes before a late invoice", () => {
  const projects = [P({ id: "a", status: "won" }), P({ id: "b", status: "won" })];
  const ms = run({ projects, pay: new Map([["a", INV({ late: 3 })], ["b", INV({ id: "m2", proof: true, late: 0 })]]) });
  assert.deepEqual(ms.map((m) => m.kind), ["pay_proof", "pay_late"]);
  assert.deepEqual(ms[0].actions.map((a) => a.type), ["proof", "received", "link"]);
});

test("a client's new request is a to-do with their own words, higher once the answer is late", () => {
  const all = Object.fromEntries(["deposit", "permit", "order", "install", "grid", "commission"].map((s) => [s, "2026-08-20"]));
  const projects = [P({ status: "won", install_progress: all, invoiced_at: ago(60) })];
  const req = { id: "r1", kind: "inverter_error", source: "client", description: "Ecranul e roșu", contact_phone: "+37369000001", created_at: ago(1) };
  const [m] = run({ projects, requests: new Map([["p1", req]]) });
  assert.deepEqual([m.kind, m.group, m.note, m.score], ["request", "talk", "Ecranul e roșu", 83]);
  assert.match(m.reason, /^dt:mv_request\{"kind":"kind:inverter_error"/);
  assert.deepEqual(m.actions.map((a) => a.type), ["tel", "link", "link"]);
  assert.equal(m.actions[1].href, "/service?tab=requests&r=r1");
  assert.equal(run({ projects, requests: new Map([["p1", { ...req, late: true }]]) })[0].score, 89);
  assert.match(run({ projects, requests: new Map([["p1", { ...req, source: "installer" }]]) })[0].reason, /^dt:mv_request_own/);
});

test("a system whose year is fine but whose last month was far below is said as one weak month", () => {
  const all = Object.fromEntries(["deposit", "permit", "order", "install", "grid", "commission"].map((s) => [s, "2026-01-10"]));
  const projects = [P({ status: "won", install_progress: all, invoiced_at: ago(200) })];
  const [m] = run({ projects, health: new Map([["p1", { ratio: 0.97, months: 7, lastMonth: new Date("2026-08-01"), low: 0.61 }]]) });
  assert.equal(m.kind, "health");
  assert.equal(m.reason, 'dt:mv_low{"p":61}');
});

test("an advance invoiced and unpaid behind later steps is not a missing tick", () => {
  const prog = { permit: "2026-09-05", order: "2026-09-08", install: "2026-09-22" };
  const kinds = (first) => run({ projects: [P({ status: "won", market: "RO", install_progress: prog, pay: { first, issued: [] } })] }).map((m) => m.kind);
  assert.deepEqual(kinds({ status: "issued", paid: false }).filter((k) => k === "gap"), []);
  assert.deepEqual(run({ projects: [P({ status: "won", market: "RO", install_progress: prog, invoiced_at: ago(1), invoice_no: "1" })] }).map((m) => m.kind), ["gap"]);
});

test("the summary counts each kind of thing once, in the order it is read out", () => {
  const ms = run({ projects: [P({ id: "a", status: "won" }), P({ id: "b", status: "draft", updated_at: ago(5) })],
    pay: new Map([["a", INV({})]]), leads: [{ id: "l", name: "Ana", status: "new", created_at: ago(1) }], meta: [{ id: "1", name: "" }] });
  assert.deepEqual(movesByGroup(ms), { money: 1, talk: 1, offers: 1, other: 1 });
  assert.deepEqual(GROUPS, ["money", "talk", "jobs", "offers", "systems", "stock"]);
});

test("a system finished a month ago with no reading at all is flagged once, below the jobs", () => {
  const all = Object.fromEntries(["deposit", "permit", "order", "install", "grid", "commission"].map((s) => [s, "2026-08-01"]));
  const [m] = run({ projects: [P({ status: "won", install_progress: all, invoiced_at: ago(60), invoice_no: "1" })] });
  assert.equal(m.kind, "unmonitored");
  assert.equal(m.group, "systems");
  assert.equal(m.actions[0].href, "/service");
  // commissioned last week: not yet
  const fresh = Object.fromEntries(Object.keys(all).map((s) => [s, "2026-09-20"]));
  assert.equal(run({ projects: [P({ status: "won", install_progress: fresh, invoiced_at: ago(5), invoice_no: "1" })] }).length, 0);
  // readings exist: the health rules take over, this one stays quiet
  const healthy = run({ projects: [P({ status: "won", install_progress: all, invoiced_at: ago(60), invoice_no: "1" })],
    health: new Map([["p1", { ratio: 0.98, months: 2, lastMonth: new Date("2026-09-01") }]]) });
  assert.equal(healthy.length, 0);
});

test("installed but not invoiced outranks the next install step", () => {
  const prog = { deposit: "2026-09-01", permit: "2026-09-05", order: "2026-09-08", install: "2026-09-20" };
  const [m] = run({ projects: [P({ status: "won", install_progress: prog })] });
  assert.equal(m.kind, "invoice");
  // billed: the meter is the operator's turn, so nothing waits on the installer until a month has gone by
  assert.equal(run({ projects: [P({ status: "won", install_progress: prog, invoiced_at: ago(1) })] }).length, 0);
  const old = { deposit: "2026-07-01", permit: "2026-07-05", order: "2026-07-08", install: "2026-08-01" };
  const [m2] = run({ projects: [P({ status: "won", install_progress: old, invoiced_at: ago(1) })] });
  assert.equal(m2.kind, "install");
  assert.equal(m2.actions[0].step, "grid");
});

test("new leads are listed, hot ones first, contacted ones not at all", () => {
  const moves = run({ leads: [
    { id: "a", name: "Cold", status: "new", created_at: ago(1), phone: "+373 1" },
    { id: "b", name: "Hot", status: "new", hot: true, created_at: ago(2) },
    { id: "c", name: "Done", status: "contacted", created_at: ago(1) },
  ] });
  assert.deepEqual(moves.map((m) => m.title), ["Hot", "Cold"]);
  assert.equal(moves[1].actions[0].type, "tel");
});

test("an underperforming system is flagged with its measured ratio", () => {
  const [m] = run({
    projects: [P({ status: "won", install_progress: Object.fromEntries(["deposit", "permit", "order", "install", "grid", "commission"].map((s) => [s, "2026-01-10"])), invoiced_at: ago(200) })],
    health: new Map([["p1", { ratio: 0.71, months: 6, lastMonth: new Date("2026-08-01") }]]),
  });
  assert.equal(m.kind, "health");
  assert.match(m.reason, /"p":71/);
});

test("lifecycle stages are exclusive and the open rate is measured on tracked proposals", () => {
  const all = ["deposit", "permit", "order", "install", "grid", "commission"];
  const projects = [
    { id: "d", status: "draft" },
    { id: "s", status: "sent" },
    { id: "o", status: "sent" },
    { id: "w", status: "won", install_progress: {} },
    { id: "i", status: "won", install_progress: { deposit: "x", permit: "x" } },
    { id: "l", status: "won", kw: 6, install_progress: Object.fromEntries(all.map((k) => [k, "x"])) },
    { id: "x", status: "lost" },
  ];
  const stats = new Map([
    ["s", { opens: 0, sentAt: ago(3) }], ["o", { opens: 4, sentAt: ago(9) }],
    ["w", { opens: 2, sentAt: ago(20) }], ["x", { opens: 1, sentAt: ago(40) }],
  ]);
  const { stages, openRate } = flowStages({ projects, stats, leads: [{ status: "new", hot: true }, { status: "archived" }] });
  assert.deepEqual([stages.leads.n, stages.drafts.n, stages.sent.n, stages.opened.n, stages.won.n, stages.installing.n, stages.live.n],
    [1, 1, 1, 1, 1, 1, 1]);
  assert.equal(stages.opened.engaged, 1);
  assert.equal(stages.installing.stepsLeft, 4);
  assert.equal(stages.live.kw, 6);
  assert.equal(openRate, 67);
});

test("a Moldovan grid file that has waited on the operator asks for a call", () => {
  const base = { id: "g1", title: "Casa Rusu", status: "won", market: "MD", updated_at: ago(30), invoiced_at: ago(1) };
  const late = run({ projects: [{ ...base, install_progress: { deposit: "2026-09-01", gridFile: { operator: "rednord", stages: { applied: "2026-09-10" } } } }] });
  const g = late.find((m) => m.kind === "grid");
  assert.ok(g, "grid move");
  assert.match(g.reason, /mv_grid/);
  assert.match(g.reason, /RED Nord/);
  const fresh = run({ projects: [{ ...base, install_progress: { deposit: "2026-09-01", gridFile: { operator: "premier", stages: { applied: "2026-09-22" } } } }] });
  assert.equal(fresh.some((m) => m.kind === "grid"), false);
  // a Romanian quote never gets a Moldovan grid reminder
  const ro = run({ projects: [{ ...base, market: "RO", install_progress: { deposit: "2026-09-01", gridFile: { stages: { applied: "2026-08-01" } } } }] });
  assert.equal(ro.some((m) => m.kind === "grid"), false);
  // no operator chosen yet: the one the editor suggests from the address
  const bejan = run({ projects: [{ ...base, title: "Casa Bejan, Ungheni", install_progress: { gridFile: { stages: { applied: "2026-09-10" } } } }] });
  assert.match(bejan.find((m) => m.kind === "grid").reason, /RED Nord/);
});

const inH = (h) => new Date(NOW + h * 36e5).toISOString();
const L = (o) => ({ id: "l1", name: "Ion Bivol", phone: "+373 68 512 003", status: "contacted", created_at: ago(9), ...o });

test("a booked site visit is a row on its day and the day before; until then nothing about the contact waits", () => {
  const of = (h) => run({ leads: [L({ visit_at: inH(h), status: "new", address: "Str. Costiujeni 14, Codru" })] });
  for (const h of [24 * 3, 24 * 5]) assert.equal(of(h).length, 0, h + " h: a later visit waits for its day");
  const [under, today, tomorrow] = [-2, 2, 20].map((h) => { const got = of(h); assert.equal(got.length, 1, h + " h: one row"); return got[0]; });
  for (const m of [under, today, tomorrow]) {
    assert.deepEqual([m.kind, m.key, m.client, m.group, m.note], ["visit", "visit:l1", "l:l1", "talk", "Str. Costiujeni 14, Codru"]);
    assert.match(m.reason, /^dt:mv_visit/);
    assert.match(m.brief, /^dt:b_visit/);
    assert.deepEqual(m.actions.map((a) => a.type), ["tel", "wa", "cal"]);
  }
  assert.ok(under.score === today.score && today.score > tomorrow.score, "today's visit stands above tomorrow's");
  const cal = tomorrow.actions[2];
  assert.deepEqual([cal.start, cal.minutes, cal.location], [inH(20), 60, "Str. Costiujeni 14, Codru"]);
});

test("a visit put away does not put away the offer it leads to", () => {
  const [before] = run({ leads: [L({ visit_at: inH(2) })] }), [after] = run({ leads: [L({ visit_at: ago(1) })] });
  assert.equal(before.key, "visit:l1");
  assert.equal(after.key, "visited:l1");
});

test("every row says whose it is, in a sentence and in a few words", () => {
  const rows = run({
    projects: [P({ id: "a" }), P({ id: "b", status: "draft", updated_at: ago(5) }), P({ id: "c", status: "won", updated_at: ago(8) })],
    stats: new Map([["a", { opens: 3, lastOpen: ago(1), sentAt: ago(6) }]]),
    leads: [L({ id: "x", status: "new", visit_at: null })],
  });
  assert.deepEqual(rows.map((m) => m.client).sort(), ["l:x", "p:a", "p:b", "p:c"]);
  for (const m of rows) assert.ok(m.reason && /^dt:b_/.test(m.brief), `${m.kind}: ${m.brief}`);
  // the channel inside a sentence is the caller's own word for it, when there is one
  const [one] = buildMoves({ now: NOW, todayKey: "2026-09-25", f: { ...f, via: () => "website form" }, leads: [L({ status: "new", visit_at: null })] });
  assert.match(one.brief, /website form/);
});

test("a follow-up with no phone on record: the link goes out again, or for the first time", () => {
  const due = { next_follow_up: "2026-09-25", updated_at: ago(0) };
  const [sent] = run({ projects: [P(due)], stats: new Map([["p1", { opens: 1, lastOpen: ago(4), sentAt: ago(6) }]]) });
  assert.equal(sent.kind, "followup");
  assert.deepEqual(sent.actions.map((a) => a.type), ["copy_link", "won", "link"]);
  const [draft] = run({ projects: [P({ ...due, status: "draft" })] });
  assert.deepEqual(draft.actions.map((a) => a.type), ["send", "link"]);
  const [rung] = run({ projects: [P(due)], phones: new Map([["p1", "+373 69 000 001"]]) });
  assert.deepEqual(rung.actions.slice(0, 2).map((a) => a.type), ["tel", "wa"]);
});

test("after the visit, the move is to send the quote, once per lead", () => {
  const moves = run({ leads: [L({ visit_at: ago(1), status: "new" })] });
  assert.equal(moves.length, 1);
  assert.equal(moves[0].kind, "visit_done");
  assert.equal(moves[0].group, "offers");
  assert.equal(moves[0].actions[0].type, "lead_quote");
  assert.equal(moves[0].href, "/leads#" + L().id, "the row opens that contact");
});

test("a visit long past falls back to the normal lead rules", () => {
  assert.equal(run({ leads: [L({ visit_at: ago(20), status: "contacted" })] }).length, 0);
  assert.equal(run({ leads: [L({ visit_at: ago(20), status: "new" })] })[0].kind, "lead");
});

test("a converted lead's visit is not a move", () => {
  assert.equal(run({ leads: [L({ visit_at: inH(3), status: "converted" })] }).length, 0);
});

test("every row's first button moves it on: finish a draft, resend an unopened offer, record a signature", () => {
  const draft = run({ projects: [P({ status: "draft", updated_at: ago(5) })] })[0];
  assert.equal(draft.kind, "draft");
  // untouched for days: opened and finished first, sent second, and the button says so
  assert.deepEqual(draft.actions.map((a) => a.type + ":" + a.label), ["link:dt:finish_offer", "send:wf:do_send"]);

  const unopened = run({ projects: [P({})], stats: new Map([["p1", { opens: 0, sentAt: ago(5) }]]) })[0];
  assert.equal(unopened.kind, "unopened");
  assert.equal(unopened.actions[0].type, "copy_link");

  const hot = run({ projects: [P({})], stats: new Map([["p1", { opens: 3, lastOpen: ago(1), sentAt: ago(4) }]]) })[0];
  assert.equal(hot.kind, "hot");
  assert.ok(hot.actions.some((a) => a.type === "won" && a.projectId === "p1"), "a signature taken offline is one tap away");
  assert.ok(hot.actions.length <= 4);
});

test("a later step recorded behind a missing one becomes a row whose button records the missing step", () => {
  const moves = run({ projects: [P({ status: "sent", install_progress: { deposit: ago(3).slice(0, 10) } })],
    stats: new Map([["p1", { opens: 2, lastOpen: ago(12), sentAt: ago(15) }]]),
    f: { ...f, stage: (id) => `stage:${id}` } });
  assert.equal(moves[0].kind, "gap");
  assert.equal(moves[0].group, "jobs");
  assert.equal(moves[0].actions[0].type, "won");
  assert.match(moves[0].actions[0].label, /^wf:do_mark_signed/);
  assert.match(moves[0].reason, /stage:signed/);
});

test("an operator wait past its rule records the stage the operator owes", () => {
  const m = run({ projects: [P({ status: "won", market: "MD", invoice_no: "F1", install_progress: {
    deposit: ago(30).slice(0, 10), gridFile: { operator: "premier", stages: { applied: ago(14).slice(0, 10) } } } })] })
    .find((x) => x.kind === "grid");
  assert.ok(m, "a grid row");
  assert.deepEqual({ type: m.actions[0].type, stage: m.actions[0].stage, operator: m.actions[0].operator }, { type: "grid", stage: "approval", operator: "premier" });
  assert.match(m.actions[0].label, /^wf:do_approval/, "the button says what gets recorded");
});

// ---- stock that follows the job (lib/stockFollow.js)
const SU = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");

test("stock: a product running low or none free, that someone is selling, gets one row to the catalog", () => {
  const stock = { short: [], items: [
    { id: "a", name: "JA Solar 440W", onHand: 30, reserved: 34, free: -4, tier: "out", sent: 0 },
    { id: "b", name: "Huawei 10K", onHand: 2, reserved: 2, free: 0, tier: "out", sent: 1 },
    { id: "c", name: "Pylontech", onHand: 3, reserved: 1, free: 2, tier: "low", sent: 0 },
    { id: "d", name: "Spare", onHand: 0, reserved: 0, free: 0, tier: "out", sent: 0 },
  ] };
  const rows = run({ stock }).filter((m) => m.kind === "stock");
  assert.deepEqual(rows.map((m) => m.key), ["stock:p:a", "stock:p:b", "stock:p:c"]);
  assert.deepEqual(rows.map((m) => m.reason), ['ot:mv_stock_over{"n":4}', "ot:mv_stock_out", 'ot:mv_stock_low{"n":2}']);
  assert.ok(rows.every((m) => m.href === "/catalog" && m.group === "stock" && m.actions[0].href === "/catalog"));
  assert.equal(rows[0].title, "JA Solar 440W");
  assert.equal(rows[0].sub, 'inv_on_hand{"n":30}');
  assert.ok(rows[0].score > rows[1].score && rows[1].score > rows[2].score);
});

test("stock: a signed job the stock cannot serve says so until its equipment is ordered", () => {
  const PANEL = SU(1);
  const won = (id, o) => P({ id, status: "won", title: "Casa " + id, bom: [{ productId: PANEL, qty: 10 }],
    install_progress: { deposit: ago(3).slice(0, 10) }, ...o });
  const projects = [won("first", { updated_at: ago(9) }), won("second", { updated_at: ago(2) })];
  const stock = stockPicture({ products: [{ id: PANEL, brand: "JA Solar", model: "440W", stock: 14, track_stock: true }], projects });
  const ms = run({ projects, stock });
  const job = ms.find((m) => m.key === "short:second");
  assert.ok(job, "the job signed last is the short one");
  assert.equal(job.group, "jobs");
  assert.equal(job.reason, 'ot:mv_stock_short{"item":"JA Solar 440W","need":10,"have":4}');
  assert.deepEqual(job.actions.map((a) => a.type + ":" + (a.step || a.href || "")), ["step:order", "link:/catalog", "link:/projects/second#workflow"]);
  assert.equal(ms.find((m) => m.key === "short:first"), undefined, "the first signed got its panels");
  // ordered: the order is on its way, so no more nagging about this job
  const ordered = [projects[0], { ...projects[1], install_progress: { ...projects[1].install_progress, order: ago(1).slice(0, 10) } }];
  const later = run({ projects: ordered, stock: stockPicture({ products: [{ id: PANEL, brand: "JA Solar", model: "440W", stock: 14, track_stock: true }], projects: ordered }) });
  assert.equal(later.find((m) => m.key === "short:second"), undefined);
});

test("meta: a Facebook page whose leads cannot be read gets one row to Settings", () => {
  const ms = run({ meta: [{ id: "101", name: "Solar Sud" }, { id: "102", name: "" }] }).filter((m) => m.kind === "meta");
  assert.deepEqual(ms.map((m) => [m.key, m.group, m.title]), [["meta:101", "other", "Solar Sud"], ["meta:102", "other", "Facebook"]]);
  assert.equal(ms[0].reason, "ot:mv_meta_broken");
  assert.equal(ms[0].href, "/settings?tab=notifications#meta-leads");
  assert.deepEqual(ms[0].actions, [{ type: "link", href: "/settings?tab=notifications#meta-leads", label: "ot:meta_see" }]);
  assert.equal(run({}).filter((m) => m.kind === "meta").length, 0, "nothing while every page is fine, or the forms are off");
});

test("stock: nothing about stock while the catalog is off", () => {
  const ms = run({ projects: [P({ status: "won", bom: [{ productId: SU(1), qty: 10 }], install_progress: { deposit: ago(3).slice(0, 10) } })] });
  assert.equal(ms.filter((m) => m.kind === "stock").length, 0);
});
