// A job billed in stages: the same invoices in e-Factura, in the accountant's two exports and on the billing page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeDb } from "./fakeDb.testutil.js";
import { stageAmounts, invoiceAmounts } from "./invoiceMath.js";
import { buildStageEfactura, validateEfactura, sfsMockAdapter } from "./efactura.js";
import { submitEfactura, latestEfactura } from "./billingFlow.js";
import { buildExportRows, billedProjects, invoicesOf, allRows } from "./export1c.js";
import { stagesFor, loadMilestones } from "./milestoneServer.js";

const CO = { legal_name: "SolarTech SRL", reg_no: "1012600012345", vat_no: "0612345", vat_rate: 20 };
const stage = (o) => ({ company_id: "C1", project_id: "P1", currency: "MDL", paid_minor: 0, term_days: 7, ...o });
const S = [
  stage({ id: "m1", seq: 1, trigger: "signed", pct: 50, amount_minor: 11187000, status: "paid", paid_minor: 11187000, invoice_no: "PF-2026-0007", issued_at: "2026-12-01T10:00:00Z" }),
  stage({ id: "m2", seq: 2, trigger: "install", pct: 40, amount_minor: 8949600, status: "issued", invoice_no: "PF-2026-0009", issued_at: "2026-12-31T23:30:00Z" }),
  stage({ id: "m3", seq: 3, trigger: "grid", pct: 10, amount_minor: 2237400, status: "planned", invoice_no: null, issued_at: null }),
];
const P1 = { id: "P1", company_id: "C1", title: "Casa Rusu", client_name: "Ana Rusu", market: "MD", invoice_no: null };
const P2 = { id: "P2", company_id: "C1", title: "Casa Pop", client_name: "Ion Pop", market: "MD", invoice_no: "PF-2026-0003", invoiced_at: "2026-12-02T09:00:00Z" };

test("a stage's VAT is split out of its own amount, and always adds up", () => {
  for (const minor of [11187000, 8949600, 100, 0, 1234567]) for (const rate of [0, 8, 20]) {
    const a = stageAmounts(minor, rate);
    assert.equal(Math.round(a.net * 100) + Math.round(a.vat * 100), minor, `${minor} at ${rate}%`);
  }
  const { gross, net, vat, rate, showVat } = invoiceAmounts({ grossEur: 111870, vatRatePct: 20 });
  assert.deepEqual(stageAmounts(11187000, 20), { gross, net, vat, rate, showVat }, "the same split as a proforma of that amount");
});

test("e-Factura takes each stage with its own number, day and amount", async () => {
  const db = fakeDb({ efactura_submissions: [], audit_log: [] }, { efactura_submissions: [["project_id", "attempt"]] });
  const inv = (m) => buildStageEfactura({ company: CO, buyer: { name: "Ana Rusu", kind: "person" }, stage: m, description: "Casa Rusu", lang: "ro" });
  const one = inv(S[0]), two = inv(S[1]);
  assert.deepEqual([one.number, one.date, one.totals.grossMinor, one.lines[0].name], ["PF-2026-0007", "2026-12-01", 11187000, "Casa Rusu, 50% la semnare"]);
  assert.equal(two.date, "2027-01-01", "the day in Chișinău");
  assert.deepEqual(validateEfactura(one), []);
  const send = (invoice) => submitEfactura(db, { companyId: "C1", projectId: "P1", invoice, adapter: sfsMockAdapter() });
  assert.equal((await send(one)).ok, true);
  assert.equal((await send(two)).ok, true, "the first stage accepted does not block the second");
  assert.equal((await send(one)).error, "already_accepted", "and neither is sent twice");
  assert.deepEqual(db.T.efactura_submissions.map((r) => [r.invoice_no, r.attempt]), [["PF-2026-0007", 1], ["PF-2026-0009", 2]]);
  assert.equal((await latestEfactura(db, "P1", "PF-2026-0009")).row.attempt, 2);
});

test("attempts that cannot be read stop a submission", async () => {
  const q = { select: () => q, eq: () => q, order: async () => ({ data: null, error: { code: "57014", message: "timeout" } }) };
  const r = await submitEfactura({ from: () => q }, { companyId: "C1", projectId: "P1", invoice: { number: "PF-1" }, adapter: sfsMockAdapter() });
  assert.deepEqual(r, { ok: false, error: "save_failed" });
});

test("1C export: a line per issued stage, payments under their stage's invoice", () => {
  const amounts = new Map([["P2", { gross: 1200, net: 1000, vat: 200, rate: 20, cur: "MDL" }]]);
  const pay = (o) => ({ currency: "MDL", method: "bank", ...o });
  const r = buildExportRows({
    projects: [P1, P2], amounts, stages: S, vatRate: 20, from: "2026-12-01", to: "2026-12-31", fiscal: new Map([["PF-2026-0007", "EF1"]]),
    payments: [pay({ project_id: "P1", milestone_id: "m1", paid_at: "2026-12-03", amount_minor: 11187000 }), pay({ project_id: "P1", milestone_id: null, paid_at: "2026-12-04", amount_minor: 100 }), pay({ project_id: "P2", paid_at: "2026-12-05", amount_minor: 120000 })],
  });
  assert.deepEqual(r.invoices.map((i) => [i.number, i.gross, i.fiscal_number]), [["PF-2026-0007", 11187000, "EF1"], ["PF-2026-0003", 120000, ""]], "the planned stage and the one of 1 January are not in December");
  assert.ok(r.invoices.every((i) => i.net + i.vat === i.gross && Number.isInteger(i.net)));
  assert.deepEqual(r.payments.map((p) => p.invoice_number), ["PF-2026-0007", "", "PF-2026-0003"]);
  assert.equal(r.customers.length, 2);
});

test("one kind of invoice per job", () => {
  const old = { gross: 1, net: 1, vat: 0, rate: 0, cur: "MDL" };
  assert.deepEqual(invoicesOf({ ...P1, invoice_no: "PF-OLD" }, S, old, 20).map((i) => i.number), ["PF-2026-0007", "PF-2026-0009"], "stages win over an older proforma");
  assert.deepEqual(invoicesOf(P2, S.map((m) => ({ ...m, status: "void" })), old, 20).map((i) => i.number), ["PF-2026-0003"], "cancelled stages do not count");
  assert.deepEqual(invoicesOf(P1, [], null, 20), []);
});

test("the exports read jobs in stages too, and never leave rows out in silence", async () => {
  const db = fakeDb({ projects: [P1, P2, { id: "P3", invoice_no: null }], pay_milestones: S });
  assert.deepEqual((await billedProjects(db, S)).map((p) => p.id).sort(), ["P1", "P2"]);
  const many = Array.from({ length: 2300 }, (_, i) => ({ id: String(i).padStart(5, "0"), project_id: "P1" }));
  const big = fakeDb({ pay_milestones: many });
  assert.equal((await stagesFor(big)).length, 2300, "past the 1,000 rows one read gives");
  assert.equal((await stagesFor(fakeDb({}), null, { strict: true })).length, 0, "no table: no stages");
  const q = { select: () => q, eq: () => q, order: () => q, range: async () => ({ data: null, error: { code: "57014", message: "timeout" } }) };
  q.then = (a) => Promise.resolve({ data: null, error: { code: "57014", message: "timeout" } }).then(a);
  const down = { from: () => q };
  await assert.rejects(stagesFor(down, null, { strict: true }));
  await assert.rejects(allRows(() => down.from("x").select("*")));
  const e = console.error; console.error = () => {};
  assert.deepEqual(await stagesFor(down), [], "a list still opens");
  console.error = e;
  assert.deepEqual(await loadMilestones(down, "P1"), { rows: [], needsDb: false, failed: true }, "unread stages are not \"no stages\"");
});

test("a job in stages never gets the older single proforma, and unread stages stop it too", async () => {
  const { issueInvoiceFor } = await import("./invoiceIssue.js");
  const run = async (res) => {
    let drawn = 0;
    const sb = { rpc: async () => { drawn++; return { data: 9 }; }, from: () => ({ select: () => ({ eq: async () => res }), update: () => ({ eq: () => ({ is: () => ({ select: async () => ({ data: [{ invoice_no: "PF-2026-0009" }], error: null }) }) }) }) }) };
    const r = await issueInvoiceFor({ sb, co: { id: "C1" }, project: { id: "P1", kw: 6 }, inv: { amounts: invoiceAmounts({ grossEur: 100, vatRatePct: 20 }), cur: "MDL", fx: 20, fxInfo: {} } });
    return [r.ok, r.error || null, drawn];
  };
  assert.deepEqual(await run({ data: [{ id: "m1", status: "planned" }], error: null }), [false, "staged", 0], "no number is spent");
  assert.deepEqual(await run({ data: null, error: { code: "57014", message: "timeout" } }), [false, "save_failed", 0]);
  assert.deepEqual(await run({ data: [{ id: "m1", status: "void" }], error: null }), [true, null, 1], "all cancelled: the single one may be issued");
});

test("the operator's meter, recorded on the grid file, issues the installation's stage, as the checklist's tick does", async () => {
  const { updateGridStatus } = await import("./gridFlow.js");
  const project = { id: "P1", company_id: "C1", status: "won", market: "MD", title: "Casa Rusu", install_progress: { deposit: "2026-12-01", gridFile: { operator: "premier", stages: { applied: "2026-11-01", permit: "2026-11-20" } } } };
  const db = fakeDb({
    projects: [project], companies: [{ id: "C1", invoice_prefix: "PF" }], pay_milestones: [S[0], { ...S[1], status: "planned", invoice_no: null, issued_at: null }, S[2]], audit_log: [], grid_submission_events: [],
    grid_submissions: [{ id: "G1", company_id: "C1", project_id: "P1", operator: "premier", status: "approved", reference: "VM-1" }],
  }, { grid_submission_events: [["submission_id", "event_id"]] });
  let n = 9;
  db.rpc = async () => ({ data: ++n, error: null });
  const r = await updateGridStatus(db, { companyId: "C1", project, submissionId: "G1", actor: { id: "U1" }, today: "2026-12-20", io: { notify: async () => {} }, to: "connected", eventId: "e1" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.issued.map((m) => [m.id, m.amount_minor]), [["m2", 8949600]]);
  assert.match(db.T.pay_milestones.find((m) => m.id === "m2").invoice_no, /^PF-\d{4}-0010$/);
  assert.deepEqual([db.T.pay_milestones[0].invoice_no, db.T.pay_milestones.find((m) => m.id === "m3").status], ["PF-2026-0007", "planned"], "the others stay as they are");
});

test("the dashboard and Documente read the stages: no second invoice is asked for", async () => {
  const { withPay } = await import("./milestones.js");
  const { paperworkFor } = await import("./paperwork.js");
  const { buildMoves } = await import("./dashboardMoves.js");
  const job = { id: "P1", title: "Casa Rusu", client_name: "Ana", status: "won", market: "MD", updated_at: "2026-12-20T09:00:00Z", install_progress: { deposit: "2026-11-01", permit: "2026-11-05", order: "2026-11-08", install: "2026-12-10" } };
  const f = { tr: (k) => k, when: String, dur: String, date: String, month: String, step: String, doStep: String, grid: String, channel: String, money: String, request: String };
  const kinds = (p) => buildMoves({ now: Date.parse("2026-12-26T09:00:00Z"), todayKey: "2026-12-26", f, projects: [p] }).map((m) => m.kind);
  const [staged] = withPay([job], S);
  assert.ok(kinds(job).includes("invoice"), "a job never billed is still asked for its invoice");
  assert.ok(!kinds(staged).includes("invoice"));
  assert.deepEqual([paperworkFor(staged).docs.invoice.no, paperworkFor(staged).missing.includes("invoice")], ["PF-2026-0009", false]);
  assert.equal(paperworkFor(withPay([job], [S[2]])[0]).docs.invoice.state, "planned");
});
