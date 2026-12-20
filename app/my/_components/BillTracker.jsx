"use client";
// app/my/_components/BillTracker.jsx: 5a. The person's electricity bills, month by month: what they used, what they paid, their own price per
// kWh, and (with a saved estimate for the house) what that estimate's panels would have covered directly, priced at the person's own price.
// The figures come from lib/my/home.js billYear; nothing here invents a tariff.
import { useState } from "react";
import { billYear, BILL_CURRENCIES } from "../../../lib/my/home.js";
import { fmtNum, fmtMonth, fmtMoney, fmtDate, fmtPrice, unitKwh } from "../../../lib/my/views.js";
import MonthChart from "./MonthChart.jsx";
import ConfirmDialog from "./ConfirmDialog.jsx";
import useHydrated from "./useHydrated.js";
import { fill, useHomeCall } from "./homeCommon.js";

export default function BillTracker({ copy: c, lang, propertyId, bills, estimate, defaultMonth }) {
  const ready = useHydrated();
  const { busy, msg, run, fieldError, errors } = useHomeCall(c);
  const [del, setDel] = useState(null);
  const y = billYear(bills, estimate);
  const last = y.rows.length ? y.rows[y.rows.length - 1].currency : "MDL";
  const price = (v, cur) => (v == null ? "" : `${fmtPrice(v, lang)} ${cur}`);

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const body = { month: String(f.get("month") || ""), kwh: String(f.get("kwh") || ""), amount: String(f.get("amount") || ""), currency: String(f.get("currency") || "") };
    const r = await run("POST", `/api/my/properties/${propertyId}/bills`, body, (b) => (b.replaced ? c.replaced_ok : c.saved_ok));
    if (r && r.ok) { form.elements.kwh.value = ""; form.elements.amount.value = ""; }
  }

  return (
    <section className="card stack home-sec" aria-labelledby="hb-h">
      <h2 className="h3" id="hb-h">{c.hb_h}</h2>
      <p className="muted home-lead">{c.hb_lead}</p>

      <form className="home-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>{c.month_l}</span>
          <input className="inp" type="month" name="month" id="hb-month" defaultValue={defaultMonth} placeholder="2026-11" required aria-invalid={errors.month ? "true" : "false"} aria-describedby="hb-month-e" />
          <span className="ferr" id="hb-month-e">{fieldError("month")}</span>
        </label>
        <label className="field">
          <span>{c.hb_kwh}</span>
          <input className="inp" name="kwh" id="hb-kwh" inputMode="decimal" required aria-invalid={errors.kwh ? "true" : "false"} aria-describedby="hb-kwh-e" />
          <span className="ferr" id="hb-kwh-e">{fieldError("kwh")}</span>
        </label>
        <label className="field">
          <span>{c.hb_amount}</span>
          <input className="inp" name="amount" id="hb-amount" inputMode="decimal" required aria-invalid={errors.amount ? "true" : "false"} aria-describedby="hb-amount-e" />
          <span className="ferr" id="hb-amount-e">{fieldError("amount")}</span>
        </label>
        <label className="field">
          <span>{c.cur_l}</span>
          <select className="inp sel" name="currency" id="hb-cur" defaultValue={last}>
            {BILL_CURRENCIES.map((k) => <option key={k} value={k}>{c["cur_" + k]}</option>)}
          </select>
        </label>
        <div className="home-form-go">
          <button className="btn btn-green" type="submit" disabled={!ready || busy}>{busy ? c.working : c.hb_save}</button>
        </div>
        <small className="home-form-hint">{c.hb_same_month}</small>
        <p className={`msg${msg.ok ? " msg-ok" : ""}`} role="status">{msg.text}</p>
      </form>

      {y.rows.length ? (
        <>
          <MonthChart
            ariaLabel={c.hb_chart}
            fmt={(n) => fmtNum(n, lang, 0)}
            rows={y.rows.map((r) => ({ key: r.month, label: fmtMonth(r.month, lang, true).replace(/\s\d{4}$/, ""), title: `${fmtMonth(r.month, lang)}: ${fmtNum(r.kwh, lang)} ${unitKwh(lang)}, ${fmtMoney(r.amount, r.currency, lang)}`, value: r.kwh }))}
          />
          <p className="home-sum">
            {y.mixed ? c.hb_mixed : fill(c.hb_year, { n: y.months, kwh: fmtNum(y.kwh, lang, 0), amount: fmtMoney(y.amount, y.currency, lang), price: price(y.price, y.currency) })}
          </p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr><th scope="col">{c.month_l}</th><th scope="col" className="r">{c.hb_kwh}</th><th scope="col" className="r">{c.hb_amount}</th><th scope="col" className="r">{c.hb_price}</th>{estimate && estimate.selfPct != null ? <th scope="col" className="r">{c.hb_col_solar}</th> : null}<th scope="col"><span className="sr">{c.delete}</span></th></tr>
              </thead>
              <tbody>
                {[...y.rows].reverse().map((r) => (
                  <tr key={r.month}>
                    <th scope="row">{fmtMonth(r.month, lang)}</th>
                    <td className="r">{fmtNum(r.kwh, lang)}</td>
                    <td className="r">{`${fmtPrice(r.amount, lang)} ${r.currency}`}</td>
                    <td className="r">{price(r.price, r.currency)}</td>
                    {estimate && estimate.selfPct != null ? <td className="r">{r.solarKwh == null ? "" : `${fmtNum(r.solarKwh, lang, 0)} ${unitKwh(lang)}`}</td> : null}
                    <td className="r"><button type="button" className="btn btn-ghost btn-sm" disabled={!ready || busy} aria-label={fill(c.hb_del, { month: fmtMonth(r.month, lang) })} onClick={() => setDel(r.month)}>{c.delete}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {estimate && estimate.selfPct != null ? (
            <div className="note home-note">
              <p><strong>{c.hb_solar_h}.</strong> {fill(c.hb_solar, { date: fmtDate(estimate.savedAt, lang), kwp: fmtNum(estimate.kwp, lang, 1), pct: fmtNum(estimate.selfPct, lang, 0), kwh: fmtNum(y.solarKwh, lang, 0), amount: y.solarSaving == null ? "" : fmtMoney(y.solarSaving, y.currency, lang) })}</p>
              <p className="fine">{c.hb_solar_est}</p>
            </div>
          ) : <p className="fine">{c.hb_solar_none}</p>}
        </>
      ) : <p className="muted">{c.hb_none}</p>}

      <ConfirmDialog
        open={!!del} title={del ? fill(c.hb_del, { month: fmtMonth(del, lang) }) : ""} confirmLabel={c.delete} cancelLabel={c.cancel} busy={busy}
        onCancel={() => setDel(null)}
        onConfirm={async () => { const m = del; const r = await run("DELETE", `/api/my/properties/${propertyId}/bills?month=${m.slice(0, 7)}`, undefined, c.deleted_ok); if (r) setDel(null); }}
      />
    </section>
  );
}
