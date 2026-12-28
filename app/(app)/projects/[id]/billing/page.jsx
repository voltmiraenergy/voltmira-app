// app/(app)/projects/[id]/billing/page.jsx — a job's invoices, payments and
// e-Factura (docs/INTEGRATIONS.md). A signed job is billed in stages
// (lib/milestones.js): each stage issued is an invoice, received here, and
// sent to SFS on its own. A job with the older single proforma keeps the older
// page: that one invoice and the payments made against it.
// Its own page because the proforma page opens the print dialog by itself.
// Read on the installer's session (RLS); written through lib/cashActions.js,
// /api/projects/[id]/efactura and /payments.
import { notFound } from "next/navigation";
import { supabaseServer } from "../../../../../lib/supabase.js";
import { currentCompany } from "../../../../../lib/session.js";
import { normLang } from "../../../../../lib/i18n.js";
import { xt } from "../../../../../lib/integrationText.js";
import { projectInvoice } from "../../../../../lib/invoiceServer.js";
import { buildEfacturaInvoice, buildStageEfactura, validateEfactura, efacturaAdapterFor } from "../../../../../lib/efactura.js";
import { paymentSummary } from "../../../../../lib/billing.js";
import { dayKeyOf, mdDayKey } from "../../../../../lib/tz.js";
import BackLink from "../../../../../components/BackLink.jsx";
import BillingPanel from "./BillingPanel.jsx";
import PayPlan from "../../../../../components/PayPlan.jsx";
import { loadJobPlan } from "../../../../../lib/cashActions.js";
import { pt } from "../../../../../lib/payText.js";
import "../../../dx.css";
import "./billing.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "e-Factura | VoltMira Studio" };

const missing = (e) => e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));

export default async function BillingPage(props) {
  const { id } = await props.params;
  const sb = await supabaseServer();
  const co = await currentCompany();
  const { data: p } = await sb.from("projects").select("*").eq("id", id).maybeSingle();
  if (!p || !co) notFound();
  const lang = normLang(co.lang);
  const loc = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "ro-RO";
  const today = mdDayKey(new Date());

  const [inv, plan, efq, pmq] = await Promise.all([
    projectInvoice(p, co),
    loadJobPlan(id),
    sb.from("efactura_submissions").select("id, invoice_no, attempt, status, provider, sfs_ref, fiscal_number, error_code, error_message, gross_minor, currency, created_at").eq("project_id", id).order("attempt", { ascending: false }).limit(100),
    sb.from("payments").select("*").eq("project_id", id).order("paid_at", { ascending: false }).limit(200),
  ]);
  const needsDb = !!(missing(efq.error) || missing(pmq.error));
  const attempts = efq.data || [];
  const payments = pmq.data || [];

  // the stages already invoiced; a job that has any live stage is billed only in stages
  const live = (plan?.rows || []).filter((r) => r.state !== "void");
  const stages = live.filter((r) => r.state !== "planned");
  const staged = live.length > 0;

  // what SFS would refuse, checked before the installer presses anything: one entry per invoice
  const buyerIdno = p.client_profile?.buyerIdno || "";
  const buyer = { name: p.client_name || p.title || "", kind: inv.kind, idno: buyerIdno };
  const doc = (no, stageId, invoice) => ({ no, stageId, grossMinor: invoice.totals.grossMinor, currency: invoice.currency, problems: validateEfactura(invoice), attempts: attempts.filter((a) => a.invoice_no === no) });
  const docs = staged
    ? stages.map((m) => doc(m.invoice_no, m.id, buildStageEfactura({ company: co, buyer, stage: m, description: inv.description, lang })))
    : p.invoice_no || p.status === "won"
      ? [doc(p.invoice_no || "", null, buildEfacturaInvoice({
        company: co, buyer, amounts: inv.amounts, currency: inv.cur, invoiceNo: p.invoice_no || "", date: dayKeyOf(p.invoiced_at) || today, description: inv.description,
      }))]
      : [];

  const sum = (list, f) => list.reduce((t, r) => t + f(r), 0);
  const invoicedMinor = staged ? sum(stages, (r) => r.amount_minor) : inv.grossMinor;
  const summary = staged
    ? { paidMinor: sum(stages, (r) => r.paid_minor), dueMinor: sum(stages, (r) => Math.max(0, r.amount_minor - r.paid_minor)), otherCurrency: 0, settled: stages.length > 0 && stages.every((r) => r.state === "paid") }
    : paymentSummary(payments, inv.grossMinor, inv.cur);
  const noOf = new Map(live.map((r) => [r.id, r.invoice_no]));

  return (
    <div className="dx bl">
      <BackLink href={`/projects/${id}`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
        {xt("bl_back", lang)}
      </BackLink>
      <BillingPanel
        lang={lang} loc={loc} today={today} projectId={id} title={p.title || p.client_name || ""}
        invoiceNo={p.invoice_no || ""} won={p.status === "won"} staged={staged} stages={stages} nStages={live.length}
        totalMinor={staged ? sum(live, (r) => r.amount_minor) : inv.grossMinor} currency={staged ? live[0].currency : inv.cur} invoicedMinor={invoicedMinor}
        clientIsCompany={inv.kind === "company"} buyerIdno={buyerIdno} docs={docs}
        payments={payments.map((m) => ({ ...m, invoice: m.milestone_id ? noOf.get(m.milestone_id) || "" : "" }))} summary={summary}
        mock={efacturaAdapterFor().id === "sfs_mock"} needsDb={needsDb}
        plan={plan?.plan && !(staged && stages.length === live.length) ? (
          <section className="dx-card bl-plan" aria-labelledby="bl-plan-h">
            <h2 id="bl-plan-h">{pt(stages.length ? "sch_rest_h" : "sch_h", lang)}</h2>
            <PayPlan lang={lang} mode="job" plan={plan.plan} rows={plan.rows} projectId={id} needsDb={plan.needsDb} listFixed={false} />
          </section>
        ) : null}
      />
    </div>
  );
}
