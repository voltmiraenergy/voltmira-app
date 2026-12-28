"use client";
// app/(app)/projects/[id]/steps/SummaryPanel.jsx: the offer's figures, each in one place (Batch 14, 2026-12-07). The editor used
// to print the price six times, the saving and the payback two or three times and the margin twice, across a pinned bar and its
// cards; now the steps hold the inputs and this panel alone holds the results: the price, the system, the production, what the
// home uses of it, the payback, the first year's saving and the installer's margin (marked as theirs: the client never sees it).
// On a computer it stays beside the steps while they scroll. On a phone it is a bar above the app's own bottom navigation with
// the price and the payback; a tap opens the whole summary.
import { useEffect, useState } from "react";
import { st } from "./text.js";

export default function SummaryPanel({ lang, yearsWord, fmt, num, nf, yrs, q, kwp, panels, batt, battKwh, consEff, coverage, perW, grants, materials, margin, marginPct, marginVat = 0, marginLabour = true, yieldFromPvgis, onAddCosts, empty = false, onChoose }) {
  const [open, setOpen] = useState(false);
  // the sheet closes with Escape, and on growing past the phone layout
  useEffect(() => {
    if (!open) return;
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    const mq = window.matchMedia("(min-width: 1101px)");
    const wide = () => { if (mq.matches) setOpen(false); };
    document.addEventListener("keydown", esc);
    mq.addEventListener?.("change", wide);
    return () => { document.removeEventListener("keydown", esc); mq.removeEventListener?.("change", wide); };
  }, [open]);

  // a quote with no system yet (0 kW) has no price or payback to show: it says so instead of printing zeros
  const none = st("sum_empty", lang);
  const price = empty ? none : fmt(q.e.cost);
  const payback = empty ? none : `${yrs(q.e.payback)} ${yearsWord}`;
  return (
    <aside className={"qsum" + (open ? " open" : "")} aria-labelledby="qsum-h">
      {/* the phone's bar: the price and the payback, and the way to the rest */}
      <button type="button" className="qsum-peek" aria-expanded={open} aria-controls="qsum-body" onClick={() => setOpen((o) => !o)}>
        <span className="qsum-peek-v"><small>{st("sum_price", lang)}</small><b>{price}</b></span>
        <span className="qsum-peek-v"><small>{st("sum_payback", lang)}</small><b>{payback}</b></span>
        <span className="qsum-peek-a">{open ? st("sum_close", lang) : st("sum_open", lang)}</span>
      </button>
      <div className="qsum-body" id="qsum-body">
        <h2 className="qsum-h" id="qsum-h">{st("sum_h", lang)}</h2>
        {empty && (
          <p className="qsum-empty">{st("sum_empty_p", lang)}{" "}
            {onChoose && <button type="button" className="qsum-link" onClick={() => { setOpen(false); onChoose(); }}>{st("sum_choose", lang)}</button>}
          </p>
        )}
        <dl className="qsum-list" aria-live="polite">
          <div className="qsum-row is-key">
            <dt>{st("sum_price", lang)}</dt>
            <dd className="qsum-v">{price}</dd>
            <dd className="qsum-s">{grants > 0 ? st("sum_grant", lang, { v: fmt(q.e.grossCost) }) : perW || ""}</dd>
          </div>
          <div className="qsum-row">
            <dt>{st("sum_system", lang)}</dt>
            <dd className="qsum-v">{nf(kwp, kwp >= 100 ? 0 : 2)} <small>kWp</small></dd>
            <dd className="qsum-s">
              {panels ? st("sum_panels", lang, { n: num(panels.count), w: panels.watt }) : st("sum_typed", lang)}
              {batt && battKwh > 0 ? <>; {st("sum_batt", lang, { v: nf(battKwh, Number.isInteger(+battKwh) ? 0 : 1) })}</> : null}
            </dd>
          </div>
          <div className="qsum-row">
            <dt>{st("sum_prod", lang)}</dt>
            <dd className="qsum-v">{num(q.e.prod0)} <small>kWh</small></dd>
            <dd className="qsum-s">{yieldFromPvgis ? st("sum_prod_pvgis", lang) : st("sum_prod_default", lang)}</dd>
          </div>
          <div className="qsum-row">
            <dt>{st("sum_self", lang)}</dt>
            <dd className="qsum-v">{Math.round(q.e.self * 100)}%</dd>
            <dd className="qsum-s">{consEff > 0 ? st("sum_cover", lang, { n: Math.round(coverage * 100) }) : ""}</dd>
          </div>
          <div className="qsum-row is-pay">
            <dt>{st("sum_payback", lang)}</dt>
            <dd className="qsum-v">{payback}</dd>
            <dd className="qsum-s">{empty ? "" : st("sum_range", lang, { a: yrs(q.o.payback), b: yrs(q.p.payback) })}</dd>
          </div>
          <div className="qsum-row">
            <dt>{st("sum_y1", lang)}</dt>
            <dd className="qsum-v">{empty ? none : fmt(q.e.year1)}</dd>
            <dd className="qsum-s">{empty ? "" : st("sum_month", lang, { v: fmt(q.e.year1 / 12) })}</dd>
          </div>
          <div className={"qsum-row qsum-margin" + (materials > 0 ? (margin < 0 ? " neg" : " pos") : "")}>
            <dt>{st("sum_margin", lang)} <span className="vm-tag">{st("sum_private", lang)}</span></dt>
            {materials > 0 ? (
              <>
                <dd className="qsum-v">{fmt(margin)}</dd>
                <dd className="qsum-s">{st("sum_margin_of", lang, { p: marginPct, v: fmt(materials) })}{marginVat > 0 ? "; " + st("sum_margin_vat", lang, { n: nf(marginVat, 0) }) : ""}
                  {!marginLabour && <>{"; "}<button type="button" className="qsum-link" onClick={() => { setOpen(false); onAddCosts(); }}>{st("sum_margin_nolabour", lang)}</button></>}</dd>
              </>
            ) : (
              <dd className="qsum-s"><button type="button" className="qsum-link" onClick={() => { setOpen(false); onAddCosts(); }}>{st("sum_margin_add", lang)}</button></dd>
            )}
          </div>
        </dl>
      </div>
    </aside>
  );
}
