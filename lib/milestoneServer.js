// lib/milestoneServer.js — SERVER only. The client's payments in stages in the database (supabase/add-milestones.sql):
// the stages created when a job is signed, each issued (an invoice number from the installer's own series, its due
// day) when its step is reached, void when the client gives up, and the payments recorded against them. The rules
// are lib/milestones.js; this reads and writes the rows with the service role and audits each change.
//
// syncMilestones is the one entry point: called after every change that can sign a job, tick an install step or
// lose a job (lib/acceptIo.js, lib/actions.js, lib/jobActions.js), and safe to call any number of times.
import { randomBytes } from "node:crypto";
import { planFor, stageMoves, dueOn, scheduleOf, replan } from "./milestones.js";
import { jobStepDates } from "./workflow.js";
import { mdDayKey } from "./tz.js";
import { writeAudit } from "./audit.js";

// the job's price as its invoice prints it; loaded when needed, so this file also runs under node --test (no Next)
export const invoicePrice = async ({ project, co }) => (await import("./invoiceServer.js")).projectInvoice(project, co);
const missing = (e) => !!e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "42703" || /pay_milestones|pay_schedule|does not exist|schema cache/i.test(e.message || ""));
export const newPayToken = () => randomBytes(18).toString("base64url");

/** { rows, needsDb, failed } for a job, in their order; `failed` when they could not be read, so nobody takes that for "no stages". */
export async function loadMilestones(db, projectId) {
  const { data, error } = await db.from("pay_milestones").select("*").eq("project_id", projectId).order("seq", { ascending: true });
  if (error) return { rows: [], needsDb: missing(error), failed: !missing(error) };
  return { rows: data || [], needsDb: false, failed: false };
}

/**
 * Every stage of the jobs named, or of every job the session may read; in pages, because one read stops at 1,000 rows.
 * [] when the table is not there or the read fails, so a list still opens; with `strict` a failed read throws (an
 * accountant's file must never leave invoices out in silence).
 */
export async function stagesFor(sb, projectIds = null, { strict = false } = {}) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from("pay_milestones").select("*");
    if (projectIds) q = q.in("project_id", projectIds);
    const { data, error } = await q.order("id", { ascending: true }).range(from, from + 999);
    if (error) {
      if (missing(error)) return [];
      if (strict) throw new Error(`stages not read: ${error.message}`);
      console.error("[milestones] stages not read:", error.message);
      return [];
    }
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

/** The installer's next invoice number, "PF-2026-0043": its own series, drawn by the server. */
export async function drawInvoiceNo(db, co, now = Date.now()) {
  const { data: seq, error } = await db.rpc("next_invoice_no_srv", { p_company: co.id });
  if (error || !seq) return null;
  const prefix = String(co.invoice_prefix || "PF").slice(0, 6);
  return `${prefix}-${mdDayKey(now).slice(0, 4)}-${String(seq).padStart(4, "0")}`;
}

/**
 * Bring a job's stages in line with it: created when it is signed, issued as their steps are reached, void when the
 * client gave up. Never touches a stage already paid.
 * @param {object} [o]
 * @param {(a: object) => Promise<any>} [o.price]  the job's price, { grossMinor, cur } (projectInvoice by default)
 * @returns {Promise<{ ok: boolean, issued?: object[], needsDb?: boolean, skipped?: string }>}
 */
export async function syncMilestones(db, projectId, { actor = null, now = Date.now(), price = null, io = {} } = {}) {
  try {
    const { data: p } = await db.from("projects").select("*").eq("id", projectId).maybeSingle();
    if (!p) return { ok: false, skipped: "no_project" };
    let { rows, needsDb, failed } = await loadMilestones(db, p.id);
    if (needsDb) return { ok: false, needsDb: true };
    if (failed) return { ok: false };

    // the client gave up, or the offer was reopened: what is not paid is not asked for any more
    if (p.status !== "won") {
      if (!rows.length) return { ok: true, skipped: "not_won" };
      const { cancel } = stageMoves({ status: p.status, steps: {}, rows });
      if (cancel.length) {
        const { error } = await db.from("pay_milestones").update({ status: "void", updated_at: new Date(now).toISOString() }).in("id", cancel.map((r) => r.id));
        if (error) return { ok: false };
        await writeAudit(db, { companyId: p.company_id, actor, action: "milestone.void", entity: "project", entityId: p.id, before: { ids: cancel.map((r) => r.id) }, after: { status: "void" } });
      }
      return { ok: true, issued: [] };
    }
    // one kind of invoice per job: a job already invoiced with the older single proforma is not billed again in stages
    if (!rows.length && p.invoice_no) return { ok: true, skipped: "proforma" };

    const { data: co } = await db.from("companies").select("*").eq("id", p.company_id).maybeSingle();
    if (!co) return { ok: false, skipped: "no_company" };

    // signed again after the client gave up: the void stages come back as they were
    // the steps from the checklist and the grid file together, as every screen reads them
    const steps = jobStepDates(p);
    if (rows.some((r) => r.status === "void")) {
      const pr = await (price || invoicePrice)({ project: p, co });
      const { back } = stageMoves({ status: "won", steps, rows, price: { grossMinor: pr.grossMinor, currency: pr.cur } });
      for (const b of back) {
        // a new invoice: the proof of payment sent for the cancelled one is not this one's, and its reminders start over
        const clear = { status: "planned", invoice_no: null, issued_at: null, due_on: null, proof_path: null, proof_at: null };
        const { error } = await db.from("pay_milestones").update({ ...clear, amount_minor: b.amount_minor, currency: b.currency, updated_at: new Date(now).toISOString() }).eq("id", b.id).eq("status", "void");
        if (error) return { ok: false };
        Object.assign(b, clear);
      }
      if (back.length) await db.from("pay_milestone_reminders").delete().in("milestone_id", back.map((r) => r.id));
      const byId = new Map(back.map((b) => [b.id, b]));
      rows = rows.map((r) => byId.get(r.id) || r);
    }

    if (!rows.length) {
      const pr = await (price || invoicePrice)({ project: p, co });
      const grossMinor = Math.round(Number(pr.grossMinor) || 0);
      if (!(grossMinor > 0)) return { ok: true, skipped: "no_price" };
      const plan = planFor({ grossMinor, currency: pr.cur, schedule: scheduleOf(p.pay_schedule, co.pay_schedule) });
      const ins = await db.from("pay_milestones").insert(plan.map((r) => ({ ...r, company_id: p.company_id, project_id: p.id, pay_token: newPayToken() }))).select("*");
      if (ins.error) {
        // two syncs at once (the client signs as the installer marks it signed): the other one made them
        if (ins.error.code === "23505") rows = (await loadMilestones(db, p.id)).rows;
        else return { ok: false, needsDb: missing(ins.error) };
      } else rows = ins.data || [];
    }

    // issue every planned stage whose step is reached, in order
    const issued = [];
    for (const r of stageMoves({ status: "won", steps, rows }).issue) {
      const no = await drawInvoiceNo(db, co, now);
      if (!no) return { ok: false, needsDb: true, issued };
      const at = new Date(now).toISOString();
      const set = { status: "issued", invoice_no: no, issued_at: at, due_on: dueOn(at, r.term_days), updated_at: at };
      const { data: up } = await db.from("pay_milestones").update(set).eq("id", r.id).eq("status", "planned").select("*");
      const row = Array.isArray(up) ? up[0] : up;
      if (!row) continue;   // issued by another call meanwhile
      issued.push(row);
      await writeAudit(db, { companyId: p.company_id, actor, action: "milestone.issue", entity: "pay_milestone", entityId: r.id, before: { status: "planned" }, after: { invoice_no: no, amount_minor: r.amount_minor, currency: r.currency, due_on: set.due_on } });
      if (io.logActivity) {
        await io.logActivity(db, { companyId: p.company_id, kind: "sys", key: "act_ms_issued", params: { b: p.title || p.client_name || "", n: no }, text: `Invoice ${no} issued for ${p.title || ""}`, link: `/jobs?view=cash` });
      }
    }
    return { ok: true, issued };
  } catch (e) {
    console.error("[milestones] not synced:", e?.message);
    return { ok: false };
  }
}

/**
 * A payment against a stage: recorded with the job's payments, and the stage paid once it is covered.
 * @param {{ milestoneId: string, companyId: string, amountMinor?: number, paidAt?: string, method?: string, reference?: string, actor?: object }} a
 */
export async function recordMilestonePayment(db, { milestoneId, companyId, amountMinor = null, paidAt = null, method = "bank", reference = "", actor = null, now = Date.now() }) {
  const { data: m } = await db.from("pay_milestones").select("*").eq("id", milestoneId).eq("company_id", companyId).maybeSingle();
  if (!m) return { ok: false, error: "not_found" };
  if (m.status !== "issued") return { ok: false, error: m.status === "paid" ? "already" : "not_issued" };
  const owed = Math.max(0, Number(m.amount_minor) - Number(m.paid_minor || 0));
  const amount = amountMinor == null ? owed : Math.round(Number(amountMinor));
  if (!(amount > 0)) return { ok: false, error: "amount" };
  const day = paidAt && /^\d{4}-\d{2}-\d{2}$/.test(paidAt) ? paidAt : mdDayKey(now);
  const row = {
    company_id: companyId, project_id: m.project_id, milestone_id: m.id, amount_minor: amount, currency: m.currency, paid_at: day,
    method: ["bank", "cash", "card"].includes(method) ? method : "bank", reference: String(reference || m.invoice_no || "").slice(0, 120),
    idempotency_key: `ms-${m.id}-${Number(m.paid_minor || 0)}`, created_by: actor?.id || null,
  };
  let pay = await db.from("payments").insert(row).select("id").single();
  if (pay.error?.code === "23505") {
    // the same click twice (its payment is there and this stage has not counted it yet), or a key left by an earlier payment after another
    // was removed: that one is a new payment, and used to be dropped while the screen said it was saved
    const { data: had } = await db.from("payments").select("amount_minor").eq("milestone_id", m.id);
    const sum = (had || []).reduce((t, x) => t + (Number(x.amount_minor) || 0), 0);
    if (sum <= Number(m.paid_minor || 0)) pay = await db.from("payments").insert({ ...row, idempotency_key: `${row.idempotency_key}-${randomBytes(6).toString("hex")}`.slice(0, 80) }).select("id").single();
  }
  if (pay.error && pay.error.code !== "23505") return { ok: false, error: missing(pay.error) ? "needs_db" : "save_failed" };
  // the same click twice: the payment is already there; the stage is still brought in line below, so a first try
  // that saved the payment but not the stage is finished by the second
  const again = !!pay.error;
  const sync = await syncMilestonePaid(db, m, { day, now });
  if (!sync.ok) return { ok: false, error: "save_failed" };
  if (!again) await writeAudit(db, { companyId, actor, action: "milestone.paid", entity: "pay_milestone", entityId: m.id, before: { paid_minor: m.paid_minor, status: m.status }, after: { ...sync.set, amount_minor: amount } });
  return again ? { ok: true, already: true, milestone: { ...m, ...sync.set } } : { ok: true, milestone: { ...m, ...sync.set } };
}

/**
 * A stage's paid amount from its payments, the source of truth (never added onto a stale figure), and its status
 * from that: paid when covered, else still issued. Checked; safe to run again; used after a payment is recorded or
 * removed.
 * @returns {Promise<{ ok: boolean, set?: object }>}
 */
export async function syncMilestonePaid(db, m, { day = null, now = Date.now() } = {}) {
  const { data: pays, error } = await db.from("payments").select("amount_minor, paid_at").eq("milestone_id", m.id);
  if (error) return { ok: false };
  const paidMinor = (pays || []).reduce((t, x) => t + (Number(x.amount_minor) || 0), 0);
  const full = paidMinor >= Number(m.amount_minor) && paidMinor > 0;
  const last = (pays || []).map((x) => x.paid_at).filter(Boolean).sort().pop() || day || null;
  const set = { paid_minor: paidMinor, paid_at: paidMinor > 0 ? last : null, status: full ? "paid" : m.status === "planned" ? "planned" : "issued", updated_at: new Date(now).toISOString() };
  const { error: uErr } = await db.from("pay_milestones").update(set).eq("id", m.id);
  if (uErr) return { ok: false };
  if (m.trigger === "signed" && m.project_id) await depositFollows(db, m, set);
  return { ok: true, set };
}

/**
 * The first invoice is the advance: paid in full, it ticks "Avans" on the job on the day it was paid; its payment
 * removed, the tick it set goes too (a tick with another day, set by hand, stays).
 */
async function depositFollows(db, m, set) {
  const { data: p } = await db.from("projects").select("install_progress").eq("id", m.project_id).maybeSingle();
  if (!p) return;
  const prog = { ...(p.install_progress || {}) };
  if (set.status === "paid" && !prog.deposit) prog.deposit = set.paid_at;
  else if (set.status !== "paid" && m.status === "paid" && prog.deposit && prog.deposit === m.paid_at) delete prog.deposit;
  else return;
  const { error } = await db.from("projects").update({ install_progress: prog }).eq("id", m.project_id);
  if (error) console.error("[milestones] advance not ticked:", error.message);
}

/** One job's own plan for the stages not issued yet (lib/milestones.js replan); the issued ones stay. */
export async function setJobPlan(db, { project, co, steps, termDays, actor = null, price = null }) {
  const { rows, needsDb, failed } = await loadMilestones(db, project.id);
  if (needsDb) return { ok: false, error: "needs_db" };
  if (failed) return { ok: false, error: "save_failed" };
  const pr = await (price || invoicePrice)({ project, co });
  const grossMinor = Math.round(Number(pr.grossMinor) || 0);
  if (!rows.length) {
    // not signed yet: the plan is kept on the job and used when it is
    const r = replan({ rows: [], steps, termDays, grossMinor, currency: pr.cur });
    if (!r.ok) return r;
    const { error } = await db.from("projects").update({ pay_schedule: { steps, termDays } }).eq("id", project.id);
    return error ? { ok: false, error: missing(error) ? "needs_db" : "save_failed" } : { ok: true };
  }
  const r = replan({ rows, steps, termDays, grossMinor, currency: rows[0].currency });
  if (!r.ok) return r;
  const planned = rows.filter((x) => x.status === "planned");
  if (planned.length) await db.from("pay_milestones").delete().in("id", planned.map((x) => x.id)).eq("status", "planned");
  const ins = await db.from("pay_milestones").insert(r.rows.map((x) => ({ ...x, company_id: project.company_id, project_id: project.id, pay_token: newPayToken() }))).select("*");
  if (ins.error) return { ok: false, error: "save_failed" };
  await writeAudit(db, { companyId: project.company_id, actor, action: "milestone.replan", entity: "project", entityId: project.id, before: { steps: planned.map((x) => [x.trigger, Number(x.pct)]) }, after: { steps: steps.map((x) => [x.trigger, x.pct]), termDays } });
  // a step already reached is issued at once
  return { ok: true, sync: true };
}

/**
 * A payment not tied to a stage (the job's billing page): the stages invoiced and not yet covered take it, the oldest first.
 * @returns {{ milestone_id: string|null, amount_minor: number }[]}  adds up to the amount; what is left over stays untied
 */
export function shareOut(amountMinor, currency, rows) {
  let left = Math.round(Number(amountMinor) || 0);
  const out = [];
  for (const r of [...(rows || [])].sort((a, b) => a.seq - b.seq)) {
    if (left <= 0) break;
    if (r.status !== "issued" || r.currency !== currency) continue;
    const owed = Math.max(0, Number(r.amount_minor) - (Number(r.paid_minor) || 0));
    if (!owed) continue;
    const part = Math.min(owed, left);
    out.push({ milestone_id: r.id, amount_minor: part });
    left -= part;
  }
  if (left > 0) out.push({ milestone_id: null, amount_minor: left });
  return out;
}

/**
 * After a status change from the app: the stages follow (signed creates or brings them back, anything else cancels what
 * is not paid).
 * @returns {Promise<{ issued: object[], failed: string[] }>}
 */
export async function milestonesFollow(db, projectIds, { actor = null, io = {}, price = null, now = Date.now() } = {}) {
  const issued = [], failed = [];
  for (const id of projectIds || []) {
    const r = await syncMilestones(db, id, { actor, io, price, now });
    issued.push(...(r.issued || []));
    if (!r.ok && !r.needsDb) failed.push(id);
  }
  return { issued, failed };
}
