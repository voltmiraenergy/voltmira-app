"use client";
// app/(app)/projects/[id]/billing/BillingPanel.jsx — the billing page's cards:
// the invoices of a job billed in stages (each with its state, its link and
// "received"), what is paid and due, the payments, the stages still to come,
// and e-Factura for each invoice (readiness, status, send, retry, attempts).
// A job with the older single proforma has that one invoice and a form for its
// payments. Every action goes to the server and the page re-reads what was saved.
import { useCallback, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ExternalLink, Link2 } from "lucide-react";
import { xt, efReason } from "../../../../../lib/integrationText.js";
import { pt, dayName, money as inWords } from "../../../../../lib/payText.js";
import { payRef } from "../../../../../lib/milestones.js";
import ReceivedDialog from "../../../../../components/ReceivedDialog.jsx";

const newKey = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export default function BillingPanel({ lang, loc, today, projectId, title, invoiceNo, won, staged, stages, nStages, totalMinor, currency, invoicedMinor, clientIsCompany, buyerIdno: savedIdno, docs, payments, summary, mock, needsDb, plan }) {
  const router = useRouter();
  const id = useId();
  const T = (k, v) => xt(k, lang, v);
  const P = (k, v) => pt(k, lang, v);
  const money = (minor, cur = currency) => inWords(minor, cur, lang);
  const day = (d) => new Intl.DateTimeFormat(loc, { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Chisinau" }).format(new Date(d));

  // ---- the stages' invoices
  const [recv, setRecv] = useState(null);
  const [copied, setCopied] = useState("");
  const closeRecv = useCallback(() => setRecv(null), []);
  async function copyLink(r) {
    const url = `${window.location.origin}/pay/${r.token}`;
    try { await navigator.clipboard.writeText(url); setCopied(r.id); setTimeout(() => setCopied(""), 2200); } catch { window.open(url, "_blank", "noopener"); }
  }
  const tag = (r) => r.state === "paid" ? <span className="vm-tag ok">{P("s_paid")}</span>
    : r.state === "overdue" ? <span className="vm-tag bad">{P("s_late")}</span>
      : <span className="vm-tag warn">{r.paid_minor > 0 ? P("s_part", { v: money(r.paid_minor, r.currency) }) : P(r.state === "due_soon" ? "s_due_soon" : "s_open")}</span>;

  // ---- e-Factura
  const [idno, setIdno] = useState(savedIdno);
  const [efBusy, setEfBusy] = useState("");
  const [efMsg, setEfMsg] = useState(null);
  const keyOf = (d) => d.stageId || "one";
  // the buyer's IDNO is typed here, so its check follows the field, not the saved value
  const shownFor = (d) => d.problems.filter((c) => c !== "buyer_idno" || !/^\d{13}$/.test(idno.replace(/\D/g, "")));
  const open = docs.filter((d) => d.attempts[0]?.status !== "accepted");
  const shown = [...new Set(open.flatMap(shownFor))];

  async function ef(d, action) {
    if (efBusy) return;
    setEfBusy(keyOf(d)); setEfMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/efactura`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, stage: d.stageId || undefined, buyerIdno: idno }) });
      const j = await res.json().catch(() => ({}));
      if (!j.ok && !j.submission) setEfMsg(efReason(j.error, lang));
      router.refresh();
    } catch { setEfMsg(efReason("other", lang)); }
    finally { setEfBusy(""); }
  }

  const statusLine = (a) => a.status === "accepted" ? T("ef_st_accepted", { n: a.fiscal_number || "" })
    : a.status === "rejected" ? T("ef_st_rejected", { reason: efReason(a.error_code, lang) })
      : a.status === "error" ? T("ef_st_error", { reason: efReason(a.error_code, lang) })
        : T("ef_st_submitted");

  // ---- payments
  const [form, setForm] = useState({ amount: "", currency, paidAt: today, method: "bank", reference: "" });
  const [key, setKey] = useState(newKey);
  const [pmBusy, setPmBusy] = useState(false);
  const [pmMsg, setPmMsg] = useState(null);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setPmMsg(null); };

  async function addPayment(e) {
    e.preventDefault();
    if (pmBusy) return;
    setPmBusy(true); setPmMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/payments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, idempotencyKey: key }) });
      const j = await res.json().catch(() => ({}));
      if (res.status === 400) setPmMsg(T("pm_bad"));
      else if (j.error === "staged") router.refresh();   // signed meanwhile: the page now shows its stages
      else if (!j.ok) setPmMsg(j.error === "needs_db" ? T("bl_needs_db") : T("pm_failed"));
      else { setForm((f) => ({ ...f, amount: "", reference: "" })); setKey(newKey()); router.refresh(); }
    } catch { setPmMsg(T("pm_failed")); }
    finally { setPmBusy(false); }
  }

  async function removePayment(pid) {
    if (!window.confirm(T("pm_remove_q"))) return;
    setPmMsg(null);
    const res = await fetch(`/api/projects/${projectId}/payments?payment=${pid}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) setPmMsg(T("pm_failed"));
    router.refresh();
  }

  const sub = staged ? T("bl_sub_stages", { k: stages.length, n: nStages, total: money(totalMinor) })
    : invoiceNo ? T("bl_sub", { no: invoiceNo, total: money(totalMinor) }) : T(won ? "bl_no_number" : "bl_not_signed");
  const showMoney = staged || !!invoiceNo || won || payments.length > 0;

  return (
    <>
      <header className="dx-head">
        <div className="dx-hello">
          <h1>{T("bl_title", { title })}</h1>
          <p className="dx-summary">{sub}</p>
        </div>
        {!staged && (invoiceNo || won) && <Link className="btn ghost sm" href={`/projects/${projectId}/invoice`} target="_blank" rel="noopener noreferrer">{T("bl_open_invoice")}</Link>}
      </header>

      {needsDb && <p className="bl-note bad" role="status">{T("bl_needs_db")}</p>}

      {showMoney && (
        <section className="dx-card bl-card" aria-labelledby={`${id}-pm`}>
          <header className="dx-card-head"><div><h2 id={`${id}-pm`}>{T(staged ? "bl_invoices_h" : "pm_h")}</h2></div></header>
          <dl className="bl-sum">
            <div><dt>{T("pm_invoiced")}</dt><dd>{money(invoicedMinor)}</dd></div>
            <div><dt>{T("pm_paid")}</dt><dd>{money(summary.paidMinor)}</dd></div>
            <div><dt>{T("pm_due")}</dt><dd className={summary.settled ? "ok" : ""}>{summary.settled ? T("pm_settled") : money(summary.dueMinor)}</dd></div>
          </dl>
          {summary.otherCurrency > 0 && <p className="bl-muted">{T("pm_other_cur", { n: summary.otherCurrency })}</p>}

          {staged ? (stages.length > 0 && (
            <ul className="bl-stages">
              {stages.map((r) => (
                <li key={r.id}>
                  <div className="bl-st-what">
                    <b>{r.invoice_no}</b>
                    <small>{P("tr_" + r.trigger)}, {r.pct}%{r.due_on && r.state !== "paid" ? `, ${T("bl_due", { d: dayName(r.due_on, lang) })}` : ""}</small>
                  </div>
                  <div className="bl-st-sum"><span className="bl-amt">{money(r.amount_minor, r.currency)}</span>{tag(r)}</div>
                  <div className="bl-st-acts">
                    {r.state !== "paid" && <button type="button" className="btn primary sm" onClick={() => setRecv(r)}><Check size={14} aria-hidden="true" />{P("a_paid")}</button>}
                    {r.state !== "paid" && <button type="button" className="btn ghost sm" onClick={() => copyLink(r)}><Link2 size={14} aria-hidden="true" />{P(copied === r.id ? "a_copied" : "a_copy")}</button>}
                    <a className="btn ghost sm" href={`/pay/${r.token}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" />{P("a_open")}</a>
                  </div>
                </li>
              ))}
            </ul>
          )) : (
            <form className="bl-form bl-pay" onSubmit={addPayment}>
              <label className="bl-field"><span>{T("pm_amount")}</span><input className="input" inputMode="decimal" required value={form.amount} onChange={set("amount")} /></label>
              <label className="bl-field"><span>{T("pm_currency")}</span>
                <select className="input" value={form.currency} onChange={set("currency")}>{["MDL", "EUR", "RON", "UAH"].map((c) => <option key={c} value={c}>{c}</option>)}</select>
              </label>
              <label className="bl-field"><span>{T("pm_date")}</span><input className="input" type="date" required max={today} value={form.paidAt} onChange={set("paidAt")} /></label>
              <label className="bl-field"><span>{T("pm_method")}</span>
                <select className="input" value={form.method} onChange={set("method")}>{["bank", "cash", "card"].map((m) => <option key={m} value={m}>{T("pm_m_" + m)}</option>)}</select>
              </label>
              <label className="bl-field bl-wide"><span>{T("pm_reference")}</span><input className="input" maxLength={120} value={form.reference} onChange={set("reference")} /></label>
              <button type="submit" className="btn primary sm" disabled={pmBusy || needsDb || !form.amount.trim()}>{pmBusy ? T("pm_saving") : T("pm_add")}</button>
            </form>
          )}
          {pmMsg && <p className="bl-note bad" role="alert">{pmMsg}</p>}

          {staged && payments.length > 0 && <h3 className="bl-h3">{T("pm_got_h")}</h3>}
          {payments.length === 0 ? <p className="bl-muted">{T("pm_none")}</p> : (
            <ul className="bl-list">
              {payments.map((pm) => (
                <li key={pm.id}>
                  <span className="bl-amt">{money(pm.amount_minor, pm.currency)}</span>
                  <span>{day(pm.paid_at)}, {T("pm_m_" + pm.method)}{pm.invoice ? `, ${pm.invoice}` : ""}{pm.reference && payRef(pm.reference) !== payRef(pm.invoice) ? `, ${pm.reference}` : ""}{staged && !pm.invoice ? <em className="bl-loose">{T("pm_unlinked")}</em> : null}</span>
                  <button type="button" className="btn ghost sm" onClick={() => removePayment(pm.id)}>{T("pm_remove")}</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {plan}

      {docs.length > 0 && (
        <section className="dx-card bl-card" aria-labelledby={`${id}-ef`}>
          <header className="dx-card-head">
            <div>
              <h2 id={`${id}-ef`}>{T("ef_h")}</h2>
              <p>{T(staged ? "ef_lead_stages" : "ef_lead")}</p>
            </div>
          </header>
          {mock && <p className="bl-note warn">{T("ef_mock")}</p>}

          {open.length > 0 && (
            <div className="bl-ready">
              <h3>{T("ef_ready_h")}</h3>
              {shown.length === 0 ? <p className="bl-ok">{T("ef_ready_ok")}</p> : (
                <ul>
                  {shown.map((c) => <li key={c}>{efReason(c, lang)}{c.startsWith("seller_") && <> <Link href="/settings">{T("ef_settings")}</Link></>}</li>)}
                </ul>
              )}
              {clientIsCompany && (
                <label className="bl-field" htmlFor={`${id}-idno`}>
                  <span>{T("ef_buyer_idno")}</span>
                  <input id={`${id}-idno`} className="input" inputMode="numeric" maxLength={13} value={idno} onChange={(e) => setIdno(e.target.value.replace(/\D/g, ""))} />
                </label>
              )}
            </div>
          )}

          {docs.map((d) => {
            const last = d.attempts[0] || null, busy = efBusy === keyOf(d);
            const canSend = !needsDb && d.no && shownFor(d).length === 0 && !efBusy;
            return (
              <div className={"bl-doc" + (staged ? " is-stage" : "")} key={keyOf(d)}>
                {staged && <p className="bl-doc-no"><b>{d.no}</b>, {money(d.grossMinor, d.currency)}</p>}
                <p className={"bl-status s-" + (last?.status || "none")} role="status">{last ? statusLine(last) : T("ef_none")}</p>
                {last?.status !== "accepted" && (
                  <div className="bl-acts">
                    {last?.status === "submitted"
                      ? <button type="button" className="btn ghost sm" disabled={!!efBusy} onClick={() => ef(d, "refresh")}>{busy ? T("ef_sending") : T("ef_refresh")}</button>
                      : <button type="button" className={"btn sm " + (staged ? "ghost" : "primary")} disabled={!canSend} onClick={() => ef(d, "submit")}>{busy ? T("ef_sending") : last ? T("ef_retry") : T("ef_submit")}</button>}
                  </div>
                )}
                {d.attempts.length > 0 && (
                  <details className="bl-hist">
                    <summary>{T("ef_history")} ({d.attempts.length})</summary>
                    <ol>
                      {d.attempts.map((a, i) => (
                        <li key={a.id}><b>{T("ef_attempt", { n: d.attempts.length - i, date: day(a.created_at) })}</b>: {statusLine(a)}{a.sfs_ref ? `, ${a.sfs_ref}` : ""}</li>
                      ))}
                    </ol>
                  </details>
                )}
              </div>
            );
          })}
          {efMsg && <p className="bl-note bad" role="alert">{efMsg}</p>}
        </section>
      )}

      {recv && <ReceivedDialog row={recv} today={today} lang={lang} onClose={closeRecv} onSaved={() => { setRecv(null); router.refresh(); }} />}
    </>
  );
}
