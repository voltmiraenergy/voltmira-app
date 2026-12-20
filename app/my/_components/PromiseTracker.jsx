"use client";
// app/my/_components/PromiseTracker.jsx: 5b. Each month's production, as the person read it off the inverter, beside the month the checked
// offer promised, and, once NASA POWER's figure for that month is in, beside what that month's sun could give (lib/my/home.js promiseMonths).
// The words state the gap in per cent; they never call it a fault, and the page says what a gap can come from.
import { useEffect, useState } from "react";
import { promiseMonths } from "../../../lib/my/home.js";
import { fmtNum, fmtMonth, fmtDate, unitKwh } from "../../../lib/my/views.js";
import { api } from "./api.js";
import MonthChart from "./MonthChart.jsx";
import ConfirmDialog from "./ConfirmDialog.jsx";
import useHydrated from "./useHydrated.js";
import { fill, useHomeCall } from "./homeCommon.js";

export default function PromiseTracker({ copy: c, lang, propertyId, readings, promise, promiseReason, hasPlace, defaultMonth }) {
  const ready = useHydrated();
  const { busy, msg, run, fieldError, errors } = useHomeCall(c);
  const [del, setDel] = useState(null);
  // the sun of each month: { state: "idle" | "loading" | "done", sun, reason }
  const [sun, setSun] = useState({ state: "idle", sun: {}, reason: null });
  const months = readings.map((r) => String(r.month).slice(0, 7)).join(",");
  const want = !!(promise && hasPlace && readings.length);

  useEffect(() => {
    if (!want) return undefined;
    let live = true;
    // the request goes out after the page has drawn: a slow answer from NASA never holds the page
    const go = async () => {
      setSun((s) => ({ ...s, state: "loading" }));
      const r = await api("GET", `/api/my/properties/${propertyId}/sun`);
      if (!live) return;
      setSun(r.ok && r.body ? { state: "done", sun: r.body.sun || {}, reason: r.body.reason || null } : { state: "done", sun: {}, reason: "unreachable" });
    };
    const id = setTimeout(go, 0);
    return () => { live = false; clearTimeout(id); };
  }, [want, propertyId, months]);

  const p = promiseMonths(readings, promise, sun.sun || {});
  const gapText = (row) => (row.state == null ? "" : row.state === "on" ? c.pp_on : fill(row.state === "under" ? c.pp_under : c.pp_over, { pct: fmtNum(Math.abs(row.gapPct), lang, 0) }));

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const r = await run("POST", `/api/my/properties/${propertyId}/readings`, { month: String(f.get("month") || ""), kwh: String(f.get("kwh") || "") }, (b) => (b.replaced ? c.replaced_ok : c.saved_ok));
    if (r && r.ok) form.elements.kwh.value = "";
  }

  return (
    <section className="card stack home-sec" aria-labelledby="pp-h">
      <h2 className="h3" id="pp-h">{c.pp_h}</h2>
      <p className="muted home-lead">{c.pp_lead}</p>
      {promise ? (
        <p className="home-sum">{fill(c.pp_promise, { date: fmtDate(promise.checkedAt, lang), kwh: fmtNum(promise.annualKwh, lang, 0) })} <span className="muted">{promise.shapeFrom === "estimate" ? c.pp_shape_est : c.pp_shape_std}</span></p>
      ) : <p className="note">{promiseReason === "no_claim" ? c.pp_no_claim : c.pp_no_promise}</p>}

      <form className="home-form home-form-2" onSubmit={submit} noValidate>
        <label className="field">
          <span>{c.month_l}</span>
          <input className="inp" type="month" name="month" id="pp-month" defaultValue={defaultMonth} placeholder="2026-07" required aria-invalid={errors.month ? "true" : "false"} aria-describedby="pp-month-e" />
          <span className="ferr" id="pp-month-e">{fieldError("month")}</span>
        </label>
        <label className="field">
          <span>{c.pp_kwh}</span>
          <input className="inp" name="kwh" id="pp-kwh" inputMode="decimal" required aria-invalid={errors.kwh ? "true" : "false"} aria-describedby="pp-kwh-e" />
          <span className="ferr" id="pp-kwh-e">{fieldError("kwh")}</span>
        </label>
        <div className="home-form-go">
          <button className="btn btn-green" type="submit" disabled={!ready || busy}>{busy ? c.working : c.pp_save}</button>
        </div>
        <p className={`msg${msg.ok ? " msg-ok" : ""}`} role="status">{msg.text}</p>
      </form>

      {p.rows.length ? (
        <>
          <MonthChart
            ariaLabel={c.pp_chart}
            fmt={(n) => fmtNum(n, lang, 0)}
            legend={{ bar: c.pp_made, mark: sun.state === "done" && p.totals && p.totals.sunKnown ? c.pp_col_expected : c.pp_col_promised }}
            rows={p.rows.slice(-12).map((r) => ({ key: r.month, label: fmtMonth(r.month, lang, true).replace(/\s\d{4}$/, ""), title: `${fmtMonth(r.month, lang)}: ${fmtNum(r.kwh, lang)} ${unitKwh(lang)}${r.expected != null ? ` / ${fmtNum(r.expected, lang, 0)} ${unitKwh(lang)}` : ""}`, value: r.kwh, mark: r.expected }))}
          />
          {p.totals ? <p className="home-sum">{fill(c.pp_total, { kwh: fmtNum(p.totals.kwh, lang, 0), expected: fmtNum(p.totals.expected, lang, 0), state: gapText(p.totals) })}</p> : null}
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">{c.month_l}</th><th scope="col" className="r">{c.pp_made}</th>
                  {promise ? <><th scope="col" className="r">{c.pp_col_promised}</th><th scope="col" className="r">{c.pp_col_sun}</th><th scope="col" className="r">{c.pp_col_expected}</th><th scope="col">{c.pp_col_gap}</th></> : null}
                  <th scope="col"><span className="sr">{c.delete}</span></th>
                </tr>
              </thead>
              <tbody>
                {[...p.rows].reverse().map((r) => (
                  <tr key={r.month}>
                    <th scope="row">{fmtMonth(r.month, lang)}</th>
                    <td className="r">{fmtNum(r.kwh, lang)} {unitKwh(lang)}</td>
                    {promise ? (
                      <>
                        <td className="r">{fmtNum(r.promised, lang, 0)}</td>
                        <td className="r">{r.sunFactor != null ? fill(c.pp_sun_pct, { pct: fmtNum(r.sunFactor * 100, lang, 0) }) : sun.state === "loading" ? <span className="muted">{c.loading}</span> : ""}</td>
                        <td className="r">{fmtNum(r.expected, lang, 0)}</td>
                        <td>{gapText(r)}</td>
                      </>
                    ) : null}
                    <td className="r"><button type="button" className="btn btn-ghost btn-sm" disabled={!ready || busy} aria-label={fill(c.pp_del, { month: fmtMonth(r.month, lang) })} onClick={() => setDel(r.month)}>{c.delete}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {promise ? (
            <div className="stack home-notes">
              {!hasPlace ? <p className="fine">{c.pp_sun_noplace}</p>
                : sun.state === "loading" ? <p className="fine" role="status">{c.pp_sun_loading}</p>
                : sun.reason === "unreachable" ? <p className="fine">{c.pp_sun_fail}</p>
                : sun.state === "done" ? <p className="fine">{c.pp_sun_note}{p.totals && p.totals.sunKnown < p.rows.length ? ` ${c.pp_sun_some}` : ""}</p> : null}
              <p className="fine">{c.pp_fair}</p>
            </div>
          ) : null}
        </>
      ) : <p className="muted">{c.pp_none}</p>}

      <ConfirmDialog
        open={!!del} title={del ? fill(c.pp_del, { month: fmtMonth(del, lang) }) : ""} confirmLabel={c.delete} cancelLabel={c.cancel} busy={busy}
        onCancel={() => setDel(null)}
        onConfirm={async () => { const m = del; const r = await run("DELETE", `/api/my/properties/${propertyId}/readings?month=${m.slice(0, 7)}`, undefined, c.deleted_ok); if (r) setDel(null); }}
      />
    </section>
  );
}
