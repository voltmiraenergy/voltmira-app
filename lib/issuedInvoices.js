// lib/issuedInvoices.js — every invoice a workspace has issued, for the files an accountant imports (app/api/export-invoices, app/api/export-1c):
// the one-off proformas (projects.invoice_no) and the invoices of jobs billed in stages (pay_milestones). Both files used to read only the
// first kind, so a job billed in stages, which is how every signed job is billed now, never reached the accountant (2026-12-28).
// The caller's own rows (its session's client, so the row rules apply), read page by page: the database answers at most 1,000 at a time.

const PAGE = 1000;

async function all(make) {
  const out = [];
  for (let from = 0; from < 50 * PAGE; from += PAGE) {
    const { data, error } = await make().range(from, from + PAGE - 1);
    if (error) return { rows: out, error };
    out.push(...(data || []));
    if ((data || []).length < PAGE) break;
  }
  return { rows: out, error: null };
}
export { all as readAll };

/** @returns {Promise<{ projects: object[], stages: object[], error: any }>} stages: issued or paid, numbered; none before add-milestones.sql */
export async function issuedInvoices(sb) {
  const one = await all(() => sb.from("projects").select("*").not("invoice_no", "is", null).order("id", { ascending: true }));
  if (one.error) return { projects: [], stages: [], error: one.error };
  const st = await all(() => sb.from("pay_milestones").select("id, project_id, seq, status, invoice_no, issued_at, amount_minor, currency")
    .not("invoice_no", "is", null).in("status", ["issued", "paid"]).order("id", { ascending: true }));
  const stages = st.error ? [] : st.rows;
  const have = new Set(one.rows.map((p) => p.id));
  const need = [...new Set(stages.map((s) => s.project_id))].filter((id) => !have.has(id));
  const projects = [...one.rows];
  for (let i = 0; i < need.length; i += 100) {
    const { data, error } = await sb.from("projects").select("*").in("id", need.slice(i, i + 100));
    if (error) return { projects: [], stages: [], error };
    projects.push(...(data || []));
  }
  return { projects, stages, error: null };
}

/** A stage's own net, VAT and total, in minor units: the VAT is inside the amount asked for, as on every proforma (lib/invoiceMath.js). */
export function stageAmounts(stage, vatRatePct) {
  const gross = Math.max(0, Math.round(Number(stage.amount_minor) || 0));
  const rate = Math.max(0, Number(vatRatePct) || 0);
  const net = rate > 0 ? Math.round(gross / (1 + rate / 100)) : gross;
  return { net, vat: gross - net, gross, rate };
}
