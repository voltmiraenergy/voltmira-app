import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeDb } from "./fakeDb.testutil.js";
import { syncMilestones, recordMilestonePayment, setJobPlan, shareOut, milestonesFollow, syncMilestonePaid } from "./milestoneServer.js";

const NOW = Date.parse("2026-10-24T08:00:00Z");
const price = async () => ({ grossMinor: 25000000, cur: "MDL" });   // 250,000 lei
const db0 = (project) => {
  const db = fakeDb({
    projects: [{ id: "P1", company_id: "C1", status: "won", title: "Casa Rusu", install_progress: {}, ...project }],
    companies: [{ id: "C1", invoice_prefix: "PF" }], pay_milestones: [], pay_milestone_reminders: [], payments: [], audit_log: [], activity: [],
  }, { pay_milestones: [["project_id", "seq"]], payments: [["company_id", "idempotency_key"]] });
  let n = 41;
  db.rpc = async (name) => (name === "next_invoice_no_srv" ? { data: ++n, error: null } : { data: null, error: { message: "no" } });
  return db;
};

test("signed: 50/40/10 planned, the first stage issued at once from the installer's series; once", async () => {
  const db = db0();
  const acts = [];
  const r = await syncMilestones(db, "P1", { now: NOW, price, io: { logActivity: async (_d, a) => acts.push(a.key) } });
  assert.equal(r.ok, true);
  assert.deepEqual(db.T.pay_milestones.map((m) => [m.seq, m.trigger, m.amount_minor, m.status, m.invoice_no]),
    [[1, "signed", 12500000, "issued", "PF-2026-0042"], [2, "install", 10000000, "planned", undefined], [3, "grid", 2500000, "planned", undefined]]);
  assert.equal(db.T.pay_milestones[0].due_on, "2026-10-31");
  assert.ok(db.T.pay_milestones.every((m) => m.pay_token.length >= 20));
  assert.deepEqual(acts, ["act_ms_issued"]);
  await syncMilestones(db, "P1", { now: NOW, price });
  assert.equal(db.T.pay_milestones.length, 3, "safe to call again");
  assert.equal(db.T.pay_milestones.filter((m) => m.invoice_no).length, 1);
});

test("an install step ticked issues its stage; a job not signed gets none", async () => {
  const db = db0();
  await syncMilestones(db, "P1", { now: NOW, price });
  db.T.projects[0].install_progress = { deposit: "2026-10-25", install: "2026-11-02" };
  await syncMilestones(db, "P1", { now: Date.parse("2026-11-02T09:00:00Z"), price });
  assert.deepEqual(db.T.pay_milestones.map((m) => [m.status, m.invoice_no || null, m.due_on || null]),
    [["issued", "PF-2026-0042", "2026-10-31"], ["issued", "PF-2026-0043", "2026-11-09"], ["planned", null, null]]);
  const d2 = db0({ status: "sent" });
  assert.equal((await syncMilestones(d2, "P1", { price })).skipped, "not_won");
  assert.equal(d2.T.pay_milestones.length, 0);
});

test("payments: part, then the rest; the stage is paid; the client gave up voids what is not paid", async () => {
  const db = db0();
  await syncMilestones(db, "P1", { now: NOW, price });
  const m1 = db.T.pay_milestones[0];
  let r = await recordMilestonePayment(db, { milestoneId: m1.id, companyId: "C1", amountMinor: 5000000, paidAt: "2026-10-26", now: NOW });
  assert.equal(r.milestone.status, "issued");
  r = await recordMilestonePayment(db, { milestoneId: m1.id, companyId: "C1", now: NOW });
  assert.deepEqual([r.milestone.status, r.milestone.paid_minor], ["paid", 12500000]);
  assert.deepEqual(db.T.payments.map((p) => [p.amount_minor, p.milestone_id, p.reference]), [[5000000, m1.id, "PF-2026-0042"], [7500000, m1.id, "PF-2026-0042"]]);
  assert.equal((await recordMilestonePayment(db, { milestoneId: m1.id, companyId: "C1" })).error, "already");
  assert.equal((await recordMilestonePayment(db, { milestoneId: m1.id, companyId: "C2" })).error, "not_found", "another workspace's");
  db.T.projects[0].status = "lost";
  await syncMilestones(db, "P1", { now: NOW, price });
  assert.deepEqual(db.T.pay_milestones.map((m) => m.status), ["paid", "void", "void"]);
  // signed again: the void stages come back
  db.T.projects[0].status = "won";
  await syncMilestones(db, "P1", { now: NOW, price });
  assert.deepEqual(db.T.pay_milestones.map((m) => m.status), ["paid", "planned", "planned"]);
});

test("a job's own plan for what is not issued yet", async () => {
  const db = db0();
  await syncMilestones(db, "P1", { now: NOW, price });
  const project = db.T.projects[0];
  assert.equal((await setJobPlan(db, { project, co: db.T.companies[0], steps: [{ trigger: "install", pct: 30 }], termDays: 7, price })).error, "sum");
  const r = await setJobPlan(db, { project, co: db.T.companies[0], steps: [{ trigger: "order", pct: 25 }, { trigger: "commission", pct: 25 }], termDays: 14, price });
  assert.equal(r.ok, true);
  assert.deepEqual(db.T.pay_milestones.map((m) => [m.seq, m.trigger, m.amount_minor, m.status]),
    [[1, "signed", 12500000, "issued"], [2, "order", 6250000, "planned"], [3, "commission", 6250000, "planned"]]);
});

test("a payment saved but its stage not updated: the retry finishes it, and removing a payment lowers the stage", async () => {
  const { recordMilestonePayment } = await import("./milestoneServer.js");
  const { removePayment } = await import("./billingFlow.js");
  const { fakeDb } = await import("./fakeDb.testutil.js");
  const db0 = fakeDb({
    pay_milestones: [{ id: "M1", company_id: "C1", project_id: "P1", amount_minor: 100000, paid_minor: 0, status: "issued", currency: "MDL", invoice_no: "STC-1" }],
    payments: [], audit_log: [],
  }, { payments: [["company_id", "idempotency_key"]] });
  let failStage = true;
  const db = { T: db0.T, from(name) { const q = db0.from(name); const run = Object.getPrototypeOf(q).run; q.run = async function () { if (failStage && name === "pay_milestones" && this.op === "update") return { data: null, error: { message: "timeout" } }; return run.call(this); }; return q; } };
  const r1 = await recordMilestonePayment(db, { milestoneId: "M1", companyId: "C1", paidAt: "2026-10-30" });
  assert.deepEqual([r1.ok, r1.error], [false, "save_failed"], "said, not reported as done");
  assert.equal(db0.T.payments.length, 1);
  assert.equal(db0.T.pay_milestones[0].status, "issued");
  failStage = false;
  const r2 = await recordMilestonePayment(db, { milestoneId: "M1", companyId: "C1", paidAt: "2026-10-30" });
  assert.equal(r2.ok, true);
  assert.equal(db0.T.payments.length, 1, "the same click twice is still one payment");
  assert.deepEqual([db0.T.pay_milestones[0].paid_minor, db0.T.pay_milestones[0].status], [100000, "paid"], "the stage caught up");
  const rm = await removePayment(db, { companyId: "C1", projectId: "P1", paymentId: db0.T.payments[0].id });
  assert.equal(rm.ok, true);
  assert.deepEqual([db0.T.pay_milestones[0].paid_minor, db0.T.pay_milestones[0].status], [0, "issued"], "a removed payment no longer counts");
});

test("taken back from signed: what is not paid is not asked for; signed again at a new price, the stages carry it", async () => {
  const db = db0();
  await syncMilestones(db, "P1", { now: NOW, price });
  db.T.pay_milestone_reminders.push({ milestone_id: db.T.pay_milestones[0].id, step: "issued" });
  db.T.projects[0].status = "sent";
  await milestonesFollow(db, ["P1"], "sent", {});
  assert.deepEqual(db.T.pay_milestones.map((m) => m.status), ["void", "void", "void"]);
  db.T.projects[0].status = "won";
  await syncMilestones(db, "P1", { now: NOW, price: async () => ({ grossMinor: 20000000, cur: "MDL" }) });
  assert.deepEqual(db.T.pay_milestones.map((m) => [m.status, m.amount_minor, m.invoice_no]), [["issued", 10000000, "PF-2026-0043"], ["planned", 8000000, null], ["planned", 2000000, null]]);
  assert.equal(db.T.pay_milestone_reminders.length, 0, "the new invoice is announced again");
});

test("signed again with a stage paid: the rest of the new price is split over what is left", async () => {
  const db = db0();
  await syncMilestones(db, "P1", { now: NOW, price });
  await recordMilestonePayment(db, { milestoneId: db.T.pay_milestones[0].id, companyId: "C1", now: NOW });
  db.T.projects[0].status = "lost"; await syncMilestones(db, "P1", { now: NOW, price });
  db.T.projects[0].status = "won";
  await syncMilestones(db, "P1", { now: NOW, price: async () => ({ grossMinor: 22500000, cur: "MDL" }) });
  assert.deepEqual(db.T.pay_milestones.map((m) => m.amount_minor), [12500000, 8000000, 2000000]);
});

test("a payment not tied to a stage covers the invoiced ones, the oldest first; what is over stays apart", () => {
  const rows = [{ id: "a", seq: 1, status: "issued", currency: "MDL", amount_minor: 100, paid_minor: 40 }, { id: "b", seq: 2, status: "issued", currency: "MDL", amount_minor: 50 }, { id: "c", seq: 3, status: "planned", currency: "MDL", amount_minor: 10 }];
  assert.deepEqual(shareOut(60, "MDL", rows), [{ milestone_id: "a", amount_minor: 60 }]);
  assert.deepEqual(shareOut(130, "MDL", rows), [{ milestone_id: "a", amount_minor: 60 }, { milestone_id: "b", amount_minor: 50 }, { milestone_id: null, amount_minor: 20 }]);
  assert.deepEqual(shareOut(60, "EUR", rows), [{ milestone_id: null, amount_minor: 60 }]);
  assert.deepEqual(shareOut(60, "MDL", []), [{ milestone_id: null, amount_minor: 60 }]);
});

test("a payment removed, then a new one of the same standing: recorded, not taken for a double click", async () => {
  const db = db0();
  await syncMilestones(db, "P1", { now: NOW, price });
  const id = db.T.pay_milestones[0].id;
  await recordMilestonePayment(db, { milestoneId: id, companyId: "C1", amountMinor: 1000000, now: NOW });
  await recordMilestonePayment(db, { milestoneId: id, companyId: "C1", amountMinor: 1000000, now: NOW });
  db.T.payments.splice(0, 1);
  await syncMilestonePaid(db, db.T.pay_milestones[0]);
  assert.equal(db.T.pay_milestones[0].paid_minor, 1000000);
  const r = await recordMilestonePayment(db, { milestoneId: id, companyId: "C1", amountMinor: 500000, now: NOW });
  assert.equal(r.ok, true); assert.ok(!r.already);
  assert.equal(db.T.payments.length, 2);
  assert.equal(db.T.pay_milestones[0].paid_minor, 1500000);
});
