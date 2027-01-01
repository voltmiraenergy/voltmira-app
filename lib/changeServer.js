// lib/changeServer.js — SERVER only. Every change that moves a job or its money goes through here: marked signed, lost,
// reopened, deleted, an install step, a grid stage, a card moved on the board. One function answers two questions with
// the same rules (lib/milestones.js stageMoves): what would happen, so the person is asked with the real figures, and
// then doing it. Nothing that issues, cancels or deletes happens before the person has said yes (Studio rework,
// 2026-12-26: one tap used to sign an offer and issue the client's first invoice).
//
// Everything outside comes in through ctx, so the rules run under node --test:
//   sb       the signed-in client (row security)     db      the service role, for stages and payments
//   user, co, actor, isOwner                         canSee  (project) => boolean, access control
//   price    the job's price ({ grossMinor, cur })   now     epoch ms
//   io       { logActivity, webhook, feeFollows, followStock, signedOnly }
import { stageMoves, planFor, scheduleOf, payOf } from "./milestones.js";
import { milestonesFollow, syncMilestones, recordMilestonePayment, invoicePrice } from "./milestoneServer.js";
import { jobStepDates } from "./workflow.js";
import { gridFor, stepOfStage } from "./gridFile.js";
import { cleanGridDetails } from "./gridDetails.js";
import { moveTo, BOARD_COLUMNS } from "./jobBoard.js";
import { JOB_STEPS, jobSteps, markStep, stepOrder } from "./jobSteps.js";
import { mdDayKey } from "./tz.js";
import { escapeHtml } from "./safe.js";

const DAY = 864e5;
const missing = (e) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
const fail = (error) => ({ ok: false, error });
const KINDS = ["won", "lost", "reopen", "delete", "step", "grid", "column"];

/** A day as sent by a screen, "YYYY-MM-DD", never in the future; today when none was. null when it is not one. */
const dayOf = (v, today, now) => {
  const d = String(v || today);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d <= mdDayKey(now + DAY) ? d : null;
};

/** install_progress after a step, a grid stage or a move on the board: the one recorder of a job's steps. Pure. */
export function nextProgress(project, change, today, now = Date.now()) {
  const market = project.market || "MD";
  const prog = { ...(project.install_progress || {}) };
  if (change.kind === "step") {
    if (!JOB_STEPS.includes(change.step)) return fail("bad_step");
    if (change.done === false) return { ok: true, prog: markStep(prog, change.step, null, market) };
    const d = dayOf(change.date, today, now);
    return d ? { ok: true, prog: markStep(prog, change.step, d, market) } : fail("bad_date");
  }
  if (change.kind === "column") {
    if (!BOARD_COLUMNS.includes(change.column)) return fail("bad_request");
    return { ok: true, prog: moveTo(prog, change.column, today, market) };
  }
  // the grid file: Moldova's operators and stages, or Ukraine's, by the quote's own market
  const grid = gridFor(project.market) || gridFor("MD");
  const patch = change.patch || {};
  const file = { operator: null, stages: {}, ...(prog.gridFile || {}) };
  file.stages = { ...(file.stages || {}) };
  if (patch.operator !== undefined) {
    if (!grid.operators[patch.operator]) return fail("bad_operator");
    file.operator = patch.operator;
  }
  if (patch.stage !== undefined) {
    if (!grid.stages.some((g) => g.id === patch.stage)) return fail("bad_stage");
    if (patch.date === null) {
      delete file.stages[patch.stage];
      // the checklist's own tick for the same event goes with it, or the step would still read as done
      const step = stepOfStage(market, patch.stage);
      if (step) delete prog[step];
    } else {
      const d = dayOf(patch.date, today, now);
      if (!d) return fail("bad_date");
      file.stages[patch.stage] = d;
    }
  }
  // the applicant's details for the operator's form (lib/gridDetails.js)
  if (patch.details !== undefined) file.details = cleanGridDetails(patch.details);
  // the power printed on the operator's approval, kW (components/portfolio/PowerCheck.jsx compares it with the offer); empty clears it
  if (patch.approvedKw !== undefined) {
    const kw = Number(patch.approvedKw);
    if (kw > 0 && kw < 1e6) file.approvedKw = Math.round(kw * 100) / 100;
    else delete file.approvedKw;
  }
  prog.gridFile = file;
  return { ok: true, prog };
}

const nameOf = (p) => p.client_name || p.title || "";
const line = (p, of) => (r) => ({ projectId: p.id, name: nameOf(p), n: r.seq, of, trigger: r.trigger, amount_minor: Number(r.amount_minor), currency: r.currency });

/** What a job's stages would do once it has this status and these steps. */
async function movesFor(ctx, p, rows, { status, prog }) {
  const steps = jobStepDates({ ...p, status, install_progress: prog });
  let price = null, noPrice = false, plan = [];
  const fresh = !rows.length && !p.invoice_no;
  if (status === "won" && !ctx.noStages && (fresh || rows.some((r) => r.status === "void"))) {
    try {
      const pr = await (ctx.price || invoicePrice)({ project: p, co: ctx.co });
      price = { grossMinor: Math.round(Number(pr.grossMinor) || 0), currency: pr.cur };
    } catch { price = null; }
    if (!(price?.grossMinor > 0)) noPrice = true;
    else if (fresh) plan = planFor({ ...price, schedule: scheduleOf(p.pay_schedule, ctx.co.pay_schedule) });
  }
  const m = stageMoves({ status, steps, rows, plan, price });
  const of = rows.length || plan.length;
  return {
    issue: m.issue.map(line(p, of)), noPrice,
    cancel: m.cancel.filter((r) => r.status === "issued").map((r) => ({ ...line(p, of)(r), invoice_no: r.invoice_no })),
  };
}

/** The invoices just issued, with what is needed to send each to its client. */
const issuedView = (issued, projects, counts) => issued.map((m) => {
  const p = projects.find((x) => x.id === m.project_id) || {};
  return {
    id: m.id, projectId: m.project_id, name: nameOf(p), n: m.seq, of: counts.get(m.project_id) || m.seq, invoice_no: m.invoice_no,
    amount_minor: Number(m.amount_minor), currency: m.currency, due_on: m.due_on, token: m.pay_token, email: p.client_email || "", phone: p.client_phone || "",
  };
});

async function stageCounts(db, ids) {
  const { data } = await db.from("pay_milestones").select("project_id").in("project_id", ids);
  const n = new Map();
  for (const r of data || []) n.set(r.project_id, (n.get(r.project_id) || 0) + 1);
  return n;
}

/** issuedView for a route that issued outside runChange (the grid submission). */
export async function issuedFor(db, issued, projects) {
  return issuedView(issued, projects, await stageCounts(db, projects.map((p) => p.id)));
}

/**
 * @param {object} ctx     see the top of the file
 * @param {object} change  { kind, ids, step?, done?, date?, patch?, column? }
 * @param {object} [o]
 * @param {boolean} [o.confirmed]  the person was asked and said yes
 * @param {boolean} [o.dry]        only the question, never the change (a change another route makes)
 * @param {boolean} [o.late]       sent from the device's offline queue: the person could not be asked, so no payment is
 *                                 recorded from a tick
 * @returns {Promise<{ ok: true, ask: object } | { ok: true, done: true, changed: number, skipped: number, issued: object[], progress?: object } | { ok: false, error: string }>}
 */
export async function runChange(ctx, change, { confirmed = false, dry = false, late = false } = {}) {
  const { sb, db, co, now = Date.now() } = ctx;
  const kind = change?.kind;
  const ids = [...new Set((Array.isArray(change?.ids) ? change.ids : []).filter((x) => typeof x === "string" && x))].slice(0, 200);
  if (!KINDS.includes(kind) || !ids.length) return fail("bad_request");
  if (kind === "delete" && !ctx.isOwner) return fail("owner_only");

  const { data: found, error: pErr } = await sb.from("projects").select("*").in("id", ids);
  if (pErr) return fail("save_failed");
  const projects = (found || []).filter((p) => p.company_id === co.id && (!ctx.canSee || ctx.canSee(p)));
  if (!projects.length) return fail("not_found");
  const mine = projects.map((p) => p.id);

  const st = await db.from("pay_milestones").select("*").in("project_id", mine);
  if (st.error && !missing(st.error)) return fail("save_failed");
  const stages = st.data || [];
  const rowsOf = (p) => stages.filter((m) => m.project_id === p.id).sort((a, b) => a.seq - b.seq);
  const c = { ...ctx, now, noStages: !!st.error };

  if (kind === "step" || kind === "grid" || kind === "column") return progressChange(c, change, projects[0], rowsOf(projects[0]), { confirmed, dry, late });
  return statusChange(c, kind, projects, rowsOf, { confirmed, dry });
}

async function progressChange(ctx, change, p, rows, { confirmed, dry, late }) {
  const { sb, db, actor, io, now } = ctx;
  if (change.kind === "column" && p.status !== "won") return fail("not_found");
  if (change.kind !== "grid" && io.signedOnly?.(p)) return fail("not_signed");
  const today = mdDayKey(now);
  const first = payOf(rows)?.first || null;
  const advanceDue = p.status === "won" && first?.status === "issued" && !first.paid;
  // a card moved from the advance to the step after it says one thing: the advance came in
  if (change.kind === "column" && advanceDue && change.column === stepOrder(p.market)[1] && jobSteps(p).current === "deposit") {
    change = { kind: "step", ids: change.ids, step: "deposit", done: true };
  }
  const n = nextProgress(p, change, today, now);
  if (!n.ok) return n;
  let { prog } = n;

  if (change.kind === "step" && change.step === "deposit") {
    // paid on its invoice: the tick follows the payment, so it is taken back there
    if (change.done === false && first?.paid) return fail("advance_paid");
    // the advance has an invoice waiting: receiving it is one event, recorded as that invoice's payment
    if (change.done !== false && advanceDue && !late) {
      const m = rows.find((r) => r.id === first.id);
      const owed = Number(m.amount_minor) - (Number(m.paid_minor) || 0);
      const day = dayOf(change.date, today, now);
      if (!day) return fail("bad_date");
      if (dry || !confirmed) return { ok: true, ask: { kind: "payment", name: nameOf(p), count: 1, issue: [], cancel: [], pay: { invoice_no: m.invoice_no, amount_minor: owed, currency: m.currency, day } } };
      const r = await recordMilestonePayment(db, { milestoneId: m.id, companyId: p.company_id, paidAt: day, actor, now });
      if (!r.ok) return fail(r.error);
      const { data: fresh } = await db.from("projects").select("install_progress").eq("id", p.id).maybeSingle();
      return { ok: true, done: true, changed: 1, skipped: 0, issued: [], progress: fresh?.install_progress || prog };
    }
  }
  // a card moved past the advance does not say the client paid: that comes from the payment
  if (change.kind === "column" && advanceDue && prog.deposit && !p.install_progress?.deposit) {
    prog = { ...prog };
    delete prog.deposit;
  } else if (!late && change.kind !== "grid") {
    // taken back, yet another record still says it happened (a meter fitted, the day it went live): said, not ignored
    const after = { ...p, install_progress: prog };
    const held = change.kind === "step" ? change.done === false && jobStepDates(after)[change.step] : jobSteps(after).current !== change.column;
    if (held) return fail("held");
  }

  const touchesSteps = change.kind !== "grid" || change.patch?.stage !== undefined;
  if (touchesSteps && p.status === "won" && !confirmed) {
    const m = await movesFor(ctx, p, rows, { status: "won", prog });
    if (m.issue.length) return { ok: true, ask: { kind: "record", name: nameOf(p), count: 1, ...m } };
  }
  if (dry) return { ok: true, ask: null };

  const { data: up, error } = await sb.from("projects").update({ install_progress: prog }).eq("id", p.id).select("id");
  if (error || !up?.length) return fail("save_failed");
  let issued = [], unsynced = false;
  if (touchesSteps) {
    // a step reached issues the client's invoice for its stage (lib/milestoneServer.js)
    if (p.status === "won") {
      const r = await syncMilestones(db, p.id, { actor, now, price: ctx.price || null, io });
      issued = r.issued || [];
      unsynced = !r.ok && !r.needsDb;
    }
    // the stock follows the installation: taken when it is recorded, returned when it is taken back (lib/stockServer.js)
    await io.followStock?.(db, { projectId: p.id, before: p, after: { ...p, install_progress: prog }, actor });
  }
  const counts = issued.length ? await stageCounts(db, [p.id]) : new Map();
  return { ok: true, done: true, changed: 1, skipped: 0, issued: issuedView(issued, [p], counts), progress: prog, ...(unsynced ? { unsynced } : {}) };
}

async function statusChange(ctx, kind, projects, rowsOf, { confirmed, dry }) {
  const { sb, db, co, actor, io, now } = ctx;
  let skipped = 0, list = projects, why = null;
  const target = new Map();

  // a job with money recorded is a record: it can be marked lost, never deleted or taken back to an offer
  if (kind === "delete" || kind === "reopen") {
    const ids = projects.map((p) => p.id);
    const [pay, ef, props] = await Promise.all([
      db.from("payments").select("project_id").in("project_id", ids),
      db.from("efactura_submissions").select("project_id").in("project_id", ids).eq("status", "accepted"),
      db.from("proposals").select("project_id, accepted_at").in("project_id", ids),
    ]);
    if ([pay, ef, props].some((r) => r.error && !missing(r.error))) return fail("save_failed");
    const paid = new Set([...(pay.data || []), ...(ef.data || [])].map((r) => r.project_id));
    const sent = new Set((props.data || []).map((r) => r.project_id));
    const signed = new Set((props.data || []).filter((r) => r.accepted_at).map((r) => r.project_id));
    list = projects.filter((p) => {
      if (kind === "reopen" && !["won", "lost"].includes(p.status)) return false;
      if (kind === "reopen" && signed.has(p.id)) { why = "signed_online"; return false; }
      if (paid.has(p.id)) { why = "has_payments"; return false; }
      target.set(p.id, sent.has(p.id) ? "sent" : "draft");
      return true;
    });
    skipped = projects.length - list.length;
    if (!list.length) return fail(why || "not_found");
  } else {
    // already there: nothing to do, and no second invoice
    list = projects.filter((p) => p.status !== kind);
    if (!list.length) return dry ? { ok: true, ask: null } : { ok: true, done: true, changed: 0, skipped: 0, issued: [] };
  }

  if (!confirmed || dry) {
    const issue = [], cancel = [];
    let noPrice = 0;
    for (const p of list) {
      const m = await movesFor(ctx, p, rowsOf(p), { status: kind === "won" ? "won" : "lost", prog: p.install_progress || {} });
      issue.push(...m.issue); cancel.push(...m.cancel);
      if (m.noPrice) noPrice++;
    }
    const wasWon = list.some((p) => p.status === "won");
    if (kind === "won" || kind === "delete" || cancel.length || wasWon) {
      return { ok: true, ask: { kind, name: list.length === 1 ? nameOf(list[0]) : "", count: list.length, skipped, issue, cancel, noPrice, wasWon } };
    }
    if (dry) return { ok: true, ask: null };
  }

  const ids = list.map((p) => p.id);
  if (kind === "delete") {
    const { data, error } = await sb.from("projects").delete().in("id", ids).select("id");
    if (error) return fail("save_failed");
    // their photos live in storage, not in a table: removed with them (lib/workspaceFiles.js)
    for (const p of list) if (!data || data.some((r) => r.id === p.id)) await io.removeFiles?.(p);
    return { ok: true, done: true, changed: data ? data.length : ids.length, skipped, issued: [] };
  }

  let changed = [];
  for (const status of new Set(ids.map((id) => target.get(id) || kind))) {
    const some = ids.filter((id) => (target.get(id) || kind) === status);
    const { data, error } = await sb.from("projects").update({ status }).in("id", some).neq("status", status).select("id");
    if (error) return fail("save_failed");
    changed.push(...(data || []).map((r) => r.id));
  }
  changed = list.filter((p) => changed.includes(p.id));
  const done = changed.map((p) => p.id);
  if (!done.length) return { ok: true, done: true, changed: 0, skipped, issued: [] };
  // the fee per won project (dormant), then the client's payments in stages
  await io.feeFollows?.(db, done, kind === "won" ? "won" : "lost", { actor });
  const { issued, failed } = await milestonesFollow(db, done, { actor, io, price: ctx.price || null, now });
  if (kind === "won") {
    for (const p of changed) {
      await io.logActivity?.(sb, {
        companyId: p.company_id, kind: "won", key: "act_won", params: { b: p.title || "" },
        text: `Marked <b>${escapeHtml(p.title || "")}</b> as won`, actor, link: `/projects/${p.id}`,
      });
    }
  }
  // one call per change, not one per row: 200 rows must not burst 200 requests at an installer's CRM
  if (kind === "won" || kind === "lost") {
    await io.webhook?.(co.id, `proposal.${kind}`, changed.length === 1
      ? { projectId: changed[0].id, title: changed[0].title || "" }
      : { projects: changed.map((p) => ({ projectId: p.id, title: p.title || "" })) });
  }
  const counts = issued.length ? await stageCounts(db, done) : new Map();
  return { ok: true, done: true, changed: done.length, skipped, issued: issuedView(issued, changed, counts), ...(failed.length ? { unsynced: true } : {}) };
}
