// lib/billingFlow.js — a quote's invoice sent to SFS e-Factura, and the
// payments a client made against it (docs/INTEGRATIONS.md). Written with the
// service role after the route has checked the project is the caller's.
//
// e-Factura: one row per attempt. A new attempt only after the last one was
// rejected or failed; unique(project_id, attempt) turns a double click into
// "in progress" rather than two submissions. A job billed in stages has one
// invoice per stage, so each invoice number has its own attempts. The amounts are recomputed on
// the server (lib/invoiceServer.js), never taken from the browser.
import { payloadHash } from "./efactura.js";
import { writeAudit } from "./audit.js";
import { syncMilestonePaid, loadMilestones, shareOut } from "./milestoneServer.js";

const missing = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
const now = () => new Date().toISOString();

/** The latest attempt for one invoice number, and the last attempt number used on the job (they are unique per job). */
export async function latestEfactura(db, projectId, invoiceNo) {
  const { data, error } = await db.from("efactura_submissions").select("*").eq("project_id", projectId).order("attempt", { ascending: false });
  if (error) return { needsDb: !!missing(error), failed: !missing(error), row: null, lastAttempt: 0 };
  return { needsDb: false, row: (data || []).find((r) => r.invoice_no === invoiceNo) || null, lastAttempt: data?.[0]?.attempt || 0 };
}

/**
 * @param {object} a
 * @param {string} a.companyId
 * @param {string} a.projectId
 * @param {object} a.invoice   lib/efactura.js buildEfacturaInvoice()
 * @param {object} a.adapter   lib/efactura.js
 * @param {object} a.actor     { id, email }
 */
export async function submitEfactura(db, { companyId, projectId, invoice, adapter, actor }) {
  if (!invoice.number) return { ok: false, error: "no_invoice_no" };
  const { needsDb, failed, row: last, lastAttempt } = await latestEfactura(db, projectId, invoice.number);
  if (needsDb) return { ok: false, error: "needs_db" };
  if (failed) return { ok: false, error: "save_failed" };   // unknown attempts: never risk sending twice
  if (last?.status === "accepted") return { ok: false, error: "already_accepted", submission: last };
  if (last?.status === "submitted") return { ok: false, error: "in_progress", submission: last };

  const attempt = lastAttempt + 1;
  const ins = await db.from("efactura_submissions").insert({
    company_id: companyId, project_id: projectId, invoice_no: invoice.number, attempt, provider: adapter.id,
    status: "submitted", payload_hash: payloadHash(invoice), gross_minor: invoice.totals.grossMinor, currency: invoice.currency,
  }).select("*").single();
  if (ins.error) return { ok: false, error: ins.error.code === "23505" ? "in_progress" : missing(ins.error) ? "needs_db" : "save_failed" };

  const r = await adapter.submit(invoice);
  const set = r.ok
    ? { status: r.status, sfs_ref: String(r.sfsRef || "").slice(0, 120), fiscal_number: String(r.fiscalNumber || "").slice(0, 120), error_code: String(r.code || "").slice(0, 80), error_message: String(r.message || "").slice(0, 500), updated_at: now() }
    : { status: "error", error_code: String(r.error || "error").slice(0, 80), updated_at: now() };
  await db.from("efactura_submissions").update(set).eq("id", ins.data.id);
  const submission = { ...ins.data, ...set };
  await writeAudit(db, {
    companyId, actor, action: "efactura.submit", entity: "project", entityId: projectId,
    before: last ? { attempt: last.attempt, status: last.status } : null,
    after: { invoiceNo: invoice.number, attempt, provider: adapter.id, status: set.status, fiscalNumber: set.fiscal_number || null, error: set.error_code || null, grossMinor: invoice.totals.grossMinor, currency: invoice.currency },
  });
  return r.ok ? { ok: true, submission } : { ok: false, error: set.error_code, submission };
}

/** A submission SFS is still processing: ask again. */
export async function refreshEfactura(db, { companyId, projectId, invoiceNo, adapter, actor }) {
  const { needsDb, failed, row } = await latestEfactura(db, projectId, invoiceNo);
  if (needsDb) return { ok: false, error: "needs_db" };
  if (failed) return { ok: false, error: "save_failed" };
  if (!row || row.status !== "submitted") return { ok: true, submission: row, unchanged: true };
  if (!row.sfs_ref) {
    // the attempt never reached SFS (the server stopped mid-way): close it so it can be retried
    const set = { status: "error", error_code: "not_sent", updated_at: now() };
    await db.from("efactura_submissions").update(set).eq("id", row.id);
    return { ok: true, submission: { ...row, ...set } };
  }
  const r = await adapter.status(row.sfs_ref);
  if (!r.ok || r.status === "submitted") return { ok: true, submission: row, unchanged: true };
  const set = { status: r.status, fiscal_number: String(r.fiscalNumber || row.fiscal_number || "").slice(0, 120), error_code: String(r.code || "").slice(0, 80), error_message: String(r.message || "").slice(0, 500), updated_at: now() };
  await db.from("efactura_submissions").update(set).eq("id", row.id);
  await writeAudit(db, { companyId, actor, action: "efactura.status", entity: "project", entityId: projectId, before: { status: row.status }, after: { attempt: row.attempt, status: set.status, fiscalNumber: set.fiscal_number || null } });
  return { ok: true, submission: { ...row, ...set } };
}

/**
 * A payment the client made. When the job is invoiced in stages it is counted against them, the oldest first: recorded on this page it
 * used to stay apart, so the stage read unpaid and the client got reminders for an invoice already paid.
 * @param {object} a.payment  lib/billing.js validatePayment().payment
 * @returns {{ ok, payment?, duplicate?, error? }}
 */
export async function recordPayment(db, { companyId, projectId, payment, actor }) {
  const { rows } = await loadMilestones(db, projectId);
  const parts = shareOut(payment.amount_minor, payment.currency, rows);
  const row = (part, i) => ({
    company_id: companyId, project_id: projectId, ...payment, created_by: actor?.id || null, amount_minor: part.amount_minor,
    ...(part.milestone_id ? { milestone_id: part.milestone_id } : {}),
    ...(i ? { idempotency_key: `${payment.idempotency_key.slice(0, 76)}:${i}` } : {}),
  });
  const list = parts.length > 1 ? parts.map(row).map((r) => ({ ...r, milestone_id: r.milestone_id || null })) : parts.map(row);
  const many = await db.from("payments").insert(list).select("*");
  const ins = { error: many.error, data: many.data?.[0] };
  if (ins.error) {
    if (ins.error.code === "23505") {
      const { data } = await db.from("payments").select("*").eq("company_id", companyId).eq("idempotency_key", payment.idempotency_key).maybeSingle();
      return { ok: true, duplicate: true, payment: data };
    }
    return { ok: false, error: missing(ins.error) ? "needs_db" : "save_failed" };
  }
  for (const part of parts) {
    const m = part.milestone_id && rows.find((r) => r.id === part.milestone_id);
    if (m && !(await syncMilestonePaid(db, m)).ok) console.error(`[payments] stage ${m.id} not updated after a payment`);
  }
  await writeAudit(db, { companyId, actor, action: "payment.record", entity: "payment", entityId: ins.data.id, before: null, after: { projectId, amountMinor: payment.amount_minor, currency: payment.currency, paidAt: payment.paid_at, method: payment.method } });
  return { ok: true, payment: ins.data };
}

/** A payment recorded by mistake. The audit keeps what it was. */
export async function removePayment(db, { companyId, projectId, paymentId, actor }) {
  const { data: row } = await db.from("payments").select("*").eq("id", paymentId).eq("company_id", companyId).eq("project_id", projectId).maybeSingle();
  if (!row) return { ok: false, error: "not_found" };
  const { error: dErr } = await db.from("payments").delete().eq("id", paymentId).eq("company_id", companyId);
  if (dErr) return { ok: false, error: missing(dErr) ? "needs_db" : "save_failed" };
  // a stage payment: the stage's paid amount follows (it was left counting the removed payment)
  if (row.milestone_id) {
    const { data: m } = await db.from("pay_milestones").select("*").eq("id", row.milestone_id).maybeSingle();
    if (m && !(await syncMilestonePaid(db, m)).ok) console.error(`[payments] stage ${m.id} not updated after a removed payment`);
  }
  await writeAudit(db, { companyId, actor, action: "payment.remove", entity: "payment", entityId: paymentId, before: { projectId, amountMinor: row.amount_minor, currency: row.currency, paidAt: row.paid_at, method: row.method, reference: row.reference }, after: null });
  return { ok: true };
}
