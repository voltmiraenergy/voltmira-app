"use client";
// components/ReceivedDialog.jsx — "the money came" for one stage's invoice: the amount (everything still owed when
// left empty) and the day. The one window for it, on the Încasări tab and on a job's billing page
// (lib/cashActions.js markReceived), so a payment is always recorded on its invoice.
import { useEffect, useState } from "react";
import AppPortal from "./AppPortal.jsx";
import { pt, money } from "../lib/payText.js";
import { markReceived } from "../lib/cashActions.js";

/** @param {{ row: { id, invoice_no, amount_minor, paid_minor, currency }, today: string, lang: string, onClose: () => void, onSaved: () => void }} p */
export default function ReceivedDialog({ row, today, lang, onClose, onSaved }) {
  const P = (k, v) => pt(k, lang, v);
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(today);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr("");
    const x = await markReceived(row.id, { amount, paidAt }).catch(() => ({ ok: false }));
    setBusy(false);
    if (x.ok || x.error === "already") onSaved();
    else setErr(P(x.error === "amount" ? "e_amount" : "e_save"));
  }

  return (
    <AppPortal>
      <div className="overlay" onClick={onClose}>
        <form className="modal rcv" role="dialog" aria-modal="true" aria-labelledby="rcv-h" onClick={(e) => e.stopPropagation()} onSubmit={save}>
          <h3 id="rcv-h">{P("mp_h", { no: row.invoice_no })}</h3>
          <div className="field">
            <label htmlFor="rcvAmt">{P("mp_amount")}</label>
            <input id="rcvAmt" className="input" inputMode="decimal" autoFocus placeholder={money(row.amount_minor - row.paid_minor, row.currency, lang)} value={amount} onChange={(e) => { setAmount(e.target.value); setErr(""); }} />
          </div>
          <div className="field">
            <label htmlFor="rcvDay">{P("mp_date")}</label>
            <input id="rcvDay" className="input" type="date" required max={today} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
          </div>
          {err && <p className="rcv-err" role="alert">{err}</p>}
          <div className="modal-acts">
            <button type="button" className="btn ghost" onClick={onClose}>{P("cancel")}</button>
            <button type="submit" className="btn primary" disabled={busy} aria-busy={busy}>{P("mp_save")}</button>
          </div>
        </form>
      </div>
      <style>{`
        .app .rcv{max-width:420px;display:grid;gap:12px}
        .app .rcv .field{margin:0}
        .app .rcv h3{margin:0;font-size:18px}
        .app .rcv-err{font-size:13px;font-weight:600;color:var(--app-bad)}
      `}</style>
    </AppPortal>
  );
}
