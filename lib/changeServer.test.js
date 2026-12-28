import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeDb } from "./fakeDb.testutil.js";
import { runChange, nextProgress } from "./changeServer.js";
import { syncMilestones } from "./milestoneServer.js";

const NOW = Date.parse("2026-12-26T08:00:00Z");
const price = async () => ({ grossMinor: 25000000, cur: "MDL" });
function setup(projects = [{}], over = {}) {
  const db = fakeDb({
    projects: projects.map((p, i) => ({ id: `P${i + 1}`, company_id: "C1", market: "MD", status: "sent", title: `Casa ${i + 1}`, client_name: `Client ${i + 1}`, client_phone: "+37369000000", install_progress: {}, ...p })),
    companies: [{ id: "C1", invoice_prefix: "PF" }], pay_milestones: [], payments: [], proposals: [], efactura_submissions: [], audit_log: [], activity: [],
    ...over,
  }, { pay_milestones: [["project_id", "seq"]], payments: [["company_id", "idempotency_key"]] });
  let n = 41;
  db.rpc = async () => ({ data: ++n, error: null });
  const calls = [];
  const ctx = {
    sb: db, db, co: { id: "C1" }, user: { id: "U1" }, actor: { id: "U1" }, isOwner: true, price, now: NOW,
    io: {
      logActivity: async (_d, a) => calls.push(a.key), webhook: async (_c, ev) => calls.push(ev),
      feeFollows: async (_d, ids, s) => calls.push("fee:" + s), followStock: async () => calls.push("stock"),
    },
  };
  return { db, ctx, calls };
}
const stages = (db) => db.T.pay_milestones.map((m) => [m.trigger, m.status]);

test("signing asks first with the invoice it would issue, and changes nothing until yes", async () => {
  const { db, ctx, calls } = setup();
  const q = await runChange(ctx, { kind: "won", ids: ["P1"] });
  assert.deepEqual([q.ask.kind, q.ask.name, q.ask.issue.map((i) => [i.n, i.of, i.amount_minor])], ["won", "Client 1", [[1, 3, 12500000]]]);
  assert.equal(db.T.projects[0].status, "sent");
  assert.deepEqual([db.T.pay_milestones.length, calls], [0, []]);
  const r = await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  assert.equal(db.T.projects[0].status, "won");
  assert.deepEqual(r.issued.map((i) => [i.invoice_no, i.n, i.of, i.amount_minor, i.due_on, i.email, !!i.token]), [["PF-2026-0042", 1, 3, 12500000, "2027-01-02", "", true]]);
  assert.deepEqual(calls, ["fee:won", "act_ms_issued", "act_won", "proposal.won"]);
  // the same press again: nothing twice
  const again = await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  assert.deepEqual([again.changed, again.issued.length], [0, 0]);
});

test("lost: an offer still out needs no question; a signed job lists the invoices it cancels", async () => {
  const a = setup();
  assert.equal((await runChange(a.ctx, { kind: "lost", ids: ["P1"] })).done, true);
  const { db, ctx } = setup();
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  const q = await runChange(ctx, { kind: "lost", ids: ["P1"] });
  assert.deepEqual(q.ask.cancel.map((c) => c.invoice_no), ["PF-2026-0042"]);
  await runChange(ctx, { kind: "lost", ids: ["P1"] }, { confirmed: true });
  assert.deepEqual(stages(db).map((s) => s[1]), ["void", "void", "void"]);
});

test("a grid step issues the stage tied to the installation and the connection, asked first with both", async () => {
  const { db, ctx } = setup();
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  const change = { kind: "grid", ids: ["P1"], patch: { stage: "meter" } };
  const q = await runChange(ctx, change);
  assert.deepEqual([q.ask.kind, q.ask.issue.map((i) => i.trigger)], ["record", ["install"]]);
  assert.equal(db.T.projects[0].install_progress.gridFile, undefined, "nothing saved before yes");
  await runChange(ctx, change, { confirmed: true });
  assert.deepEqual(stages(db), [["signed", "issued"], ["install", "issued"], ["grid", "planned"]]);
  const r = await runChange(ctx, { kind: "grid", ids: ["P1"], patch: { stage: "contract" } }, { confirmed: true });
  assert.deepEqual([r.issued.length, stages(db)[2][1]], [1, "issued"]);
  // a stage that issues nothing is recorded in one go
  assert.equal((await runChange(ctx, { kind: "grid", ids: ["P1"], patch: { stage: "applied" } })).done, true);
});

test("the advance received is one event: the invoice paid and the step ticked", async () => {
  const { db, ctx } = setup();
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  const change = { kind: "step", ids: ["P1"], step: "deposit", done: true };
  const q = await runChange(ctx, change);
  assert.deepEqual([q.ask.kind, q.ask.pay.invoice_no, q.ask.pay.amount_minor], ["payment", "PF-2026-0042", 12500000]);
  assert.equal(db.T.payments.length, 0);
  const r = await runChange(ctx, change, { confirmed: true });
  assert.equal(r.progress.deposit, "2026-12-26");
  assert.deepEqual([db.T.payments.length, db.T.pay_milestones[0].status], [1, "paid"]);
  assert.equal((await runChange(ctx, { ...change, done: false })).error, "advance_paid");
});

test("a tick from the offline queue records no payment", async () => {
  const { db, ctx } = setup();
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  const r = await runChange(ctx, { kind: "step", ids: ["P1"], step: "deposit", done: true }, { confirmed: true, late: true });
  assert.deepEqual([r.progress.deposit, db.T.payments.length], ["2026-12-26", 0]);
});

test("moving a card past the advance does not say the client paid", async () => {
  const { ctx } = setup();
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  const r = await runChange(ctx, { kind: "column", ids: ["P1"], column: "install" });
  assert.deepEqual([r.done, r.progress.deposit, r.progress.order], [true, undefined, "2026-12-26"]);
  const q = await runChange(ctx, { kind: "column", ids: ["P1"], column: "grid" });
  assert.equal(q.ask.issue[0].trigger, "install");
});

test("moving a card from the advance to the next step is the advance received: asked, and paid on its invoice", async () => {
  const { db, ctx } = setup();
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  const q = await runChange(ctx, { kind: "column", ids: ["P1"], column: "permit" });
  assert.deepEqual([q.ask.kind, q.ask.pay.amount_minor, db.T.payments.length], ["payment", 12500000, 0]);
  await runChange(ctx, { kind: "column", ids: ["P1"], column: "permit" }, { confirmed: true });
  assert.deepEqual([db.T.payments.length, db.T.pay_milestones[0].status], [1, "paid"]);
});

test("a step is recorded on the day given, never a future one, and the grid file follows", async () => {
  const { db, ctx } = setup([{ status: "won", invoice_no: "PF-OLD", install_progress: { gridFile: { stages: { applied: "2026-12-01" } } } }]);
  const set = (o) => runChange(ctx, { kind: "step", ids: ["P1"], ...o }, { confirmed: true });
  assert.equal((await set({ step: "permit", date: "2027-02-01" })).error, "bad_date");
  assert.equal((await set({ step: "permit", date: "x" })).error, "bad_date");
  await set({ step: "permit", date: "2026-12-10" });
  await set({ step: "install", date: "2026-12-20" });
  const prog = () => db.T.projects[0].install_progress;
  assert.deepEqual([prog().permit, prog().gridFile.stages], ["2026-12-10", { applied: "2026-12-01", approval: "2026-12-10", installed: "2026-12-20" }]);
  // the day corrected in one place is corrected in both
  await set({ step: "install", date: "2026-12-19" });
  assert.deepEqual([prog().install, prog().gridFile.stages.installed], ["2026-12-19", "2026-12-19"]);
  // the approval cleared in the grid file is cleared on the checklist too
  await runChange(ctx, { kind: "grid", ids: ["P1"], patch: { stage: "approval", date: null } }, { confirmed: true });
  assert.deepEqual([prog().permit, prog().gridFile.stages.approval], [undefined, undefined]);
});

test("a step another record still proves is not silently kept: it says which to correct first", async () => {
  const { db, ctx } = setup([{ status: "won", invoice_no: "PF-OLD", install_progress: { deposit: "2026-12-01", permit: "2026-12-02", order: "2026-12-03", install: "2026-12-04", gridFile: { stages: { applied: "2026-12-01", approval: "2026-12-02", installed: "2026-12-04", meter: "2026-12-10" } } } }]);
  assert.equal((await runChange(ctx, { kind: "step", ids: ["P1"], step: "install", done: false })).error, "held");
  assert.equal((await runChange(ctx, { kind: "column", ids: ["P1"], column: "order" })).error, "held");
  assert.equal(db.T.projects[0].install_progress.install, "2026-12-04");
});

test("steps queued on a device before 2026-12-26 still save: a step with no day, a grid stage with its own", async () => {
  const { db, ctx } = setup([{ status: "won", invoice_no: "PF-OLD" }]);
  // as lib/offlineReplay.js sends them: installStep [id, step, done], gridFile [id, patch]
  assert.equal((await runChange(ctx, { kind: "step", ids: ["P1"], step: "order", done: true }, { confirmed: true, late: true })).done, true);
  assert.equal((await runChange(ctx, { kind: "grid", ids: ["P1"], patch: { operator: "premier", stage: "applied", date: "2026-12-20" } }, { confirmed: true, late: true })).done, true);
  assert.equal((await runChange(ctx, { kind: "step", ids: ["P1"], step: "install", done: false }, { confirmed: true, late: true })).done, true);
  assert.deepEqual([db.T.projects[0].install_progress.order, db.T.projects[0].install_progress.gridFile.stages.applied], ["2026-12-26", "2026-12-20"]);
});

test("delete: the owner only, always asked, never a job with a payment", async () => {
  const { db, ctx } = setup([{}, { status: "won" }], { payments: [{ id: "x", project_id: "P2", company_id: "C1" }] });
  assert.equal((await runChange({ ...ctx, isOwner: false }, { kind: "delete", ids: ["P1"] })).error, "owner_only");
  assert.equal((await runChange(ctx, { kind: "delete", ids: ["P2"] }, { confirmed: true })).error, "has_payments");
  const q = await runChange(ctx, { kind: "delete", ids: ["P1", "P2"] });
  assert.deepEqual([q.ask.count, q.ask.skipped, db.T.projects.length], [1, 1, 2]);
  const r = await runChange(ctx, { kind: "delete", ids: ["P1", "P2"] }, { confirmed: true });
  assert.deepEqual([r.changed, r.skipped, db.T.projects.map((p) => p.id)], [1, 1, ["P2"]]);
});

test("reopen: back to sent or draft, the unpaid invoice cancelled; not when signed online or paid", async () => {
  const { db, ctx } = setup([{}, {}], { proposals: [{ code: "a", project_id: "P1", accepted_at: null }] });
  await runChange(ctx, { kind: "won", ids: ["P1", "P2"] }, { confirmed: true });
  assert.equal((await runChange(ctx, { kind: "reopen", ids: ["P1"] })).ask.cancel.length, 1);
  await runChange(ctx, { kind: "reopen", ids: ["P1", "P2"] }, { confirmed: true });
  assert.deepEqual(db.T.projects.map((p) => p.status), ["sent", "draft"]);
  assert.ok(db.T.pay_milestones.every((m) => m.status === "void"));
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  db.T.proposals[0].accepted_at = "2026-12-20T08:00:00Z";
  assert.equal((await runChange(ctx, { kind: "reopen", ids: ["P1"] })).error, "signed_online");
});

test("another company's, a hidden or an unknown job is not found; a failed read deletes nothing", async () => {
  const { db, ctx } = setup([{ company_id: "C2" }, {}]);
  assert.equal((await runChange(ctx, { kind: "won", ids: ["P1"] })).error, "not_found");
  assert.equal((await runChange({ ...ctx, canSee: () => false }, { kind: "won", ids: ["P2"] })).error, "not_found");
  assert.equal((await runChange(ctx, { kind: "boom", ids: ["P2"] })).error, "bad_request");
  const broken = { ...db, from: (t) => (t === "payments" ? { select: () => ({ in: async () => ({ data: null, error: { message: "timeout" } }) }) } : db.from(t)) };
  assert.equal((await runChange({ ...ctx, db: broken }, { kind: "delete", ids: ["P2"] }, { confirmed: true })).error, "save_failed");
  assert.equal(db.T.projects.length, 2);
});

test("no price yet: said in the question, and no invoice is issued", async () => {
  const { db, ctx } = setup();
  const c = { ...ctx, price: async () => ({ grossMinor: 0, cur: "MDL" }) };
  assert.equal((await runChange(c, { kind: "won", ids: ["P1"] })).ask.noPrice, 1);
  await runChange(c, { kind: "won", ids: ["P1"] }, { confirmed: true });
  assert.deepEqual([db.T.projects[0].status, db.T.pay_milestones.length], ["won", 0]);
});

test("what is announced is what is issued, for every step of a job", async () => {
  for (const change of [{ kind: "step", step: "install", done: true }, { kind: "step", step: "grid", done: true }, { kind: "column", column: "commission" }, { kind: "grid", patch: { stage: "contract" } }]) {
    const { ctx } = setup();
    await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
    const c = { ...change, ids: ["P1"] };
    const q = await runChange(ctx, c, { dry: true });
    const r = await runChange(ctx, c, { confirmed: true });
    assert.deepEqual(r.issued.map((i) => [i.n, i.amount_minor]), (q.ask?.issue || []).map((i) => [i.n, i.amount_minor]), JSON.stringify(change));
  }
});

test("a job invoiced the older way is not billed again in stages", async () => {
  const { db, ctx } = setup([{ invoice_no: "PF-2026-0007" }]);
  assert.deepEqual((await runChange(ctx, { kind: "won", ids: ["P1"] })).ask.issue, []);
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  assert.equal(db.T.pay_milestones.length, 0);
});

test("signed again at a new price: the cancelled stages share the new price", async () => {
  const { db, ctx } = setup();
  await runChange(ctx, { kind: "won", ids: ["P1"] }, { confirmed: true });
  await runChange(ctx, { kind: "lost", ids: ["P1"] }, { confirmed: true });
  const c = { ...ctx, price: async () => ({ grossMinor: 20000000, cur: "MDL" }) };
  await runChange(c, { kind: "won", ids: ["P1"] }, { confirmed: true });
  assert.deepEqual(db.T.pay_milestones.map((m) => [m.amount_minor, m.status]), [[10000000, "issued"], [8000000, "planned"], [2000000, "planned"]]);
  await syncMilestones(db, "P1", { now: NOW, price });
  assert.equal(db.T.pay_milestones[0].amount_minor, 10000000, "an issued stage keeps its amount");
});

test("nextProgress refuses what is not a step, a stage or a day", () => {
  const p = { install_progress: {}, market: "MD" };
  assert.equal(nextProgress(p, { kind: "step", step: "x" }, "2026-12-26").error, "bad_step");
  assert.equal(nextProgress(p, { kind: "grid", patch: { stage: "x" } }, "2026-12-26").error, "bad_stage");
  assert.equal(nextProgress(p, { kind: "grid", patch: { stage: "meter", date: "2027-03-01" } }, "2026-12-26", NOW).error, "bad_date");
  assert.equal(nextProgress(p, { kind: "column", column: "x" }, "2026-12-26").error, "bad_request");
});
