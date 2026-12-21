"use client";
// app/(app)/projects/[id]/steps/ConsumptionStep.jsx: step 2, what the home uses and pays (Batch 14, 2026-12-07): the year's
// consumption or its twelve months, the electricity price in the offer's currency, Moldova's day/night plan. Every saving on the
// offer is measured against these, so they come before the system is sized.
import NumInput from "../../../../../components/NumInput.jsx";
import { CheckRow, LocalMoneyInput, monthLabels } from "./shared.jsx";
import { PRICE_MAX_EUR, priceInRange } from "../../../../../lib/priceRange.js";
import { st } from "./text.js";

export default function ConsumptionStep({ c }) {
  const { lang, tr, p, pRef, update, fmt, num } = c;
  return (
    <div className="qs-cards">
      <section className="card">
        <h3>{tr("annual_cons")}</h3>
        {!p.useMonthly && (
          <div className="field qs-narrow"><label>{tr("annual_cons")}</label>
            <NumInput className="input" step="100" min="1" max="50000000" value={p.cons} onValue={(v) => update({ cons: v })} /></div>
        )}
        {c.consDefault && <p className="qs-default-note">{st("cons_default", lang)}</p>}
        <CheckRow on={p.useMonthly} label={tr("use_monthly")} sub={tr("use_monthly_sub")}
          onChange={(v) => update(v
            ? { useMonthly: true, consMonthly: (Array.isArray(p.consMonthly) && p.consMonthly.length === 12) ? p.consMonthly : Array(12).fill(Math.round((p.cons || 5000) / 12)) }
            : { useMonthly: false })} />
        {p.useMonthly && (
          <div style={{ marginTop: 12 }}>
            <div className="mo-grid">
              {monthLabels(lang).map((m, i) => (
                <div className="mo-cell" key={i}>
                  <label>{m}</label>
                  <NumInput className="input mo-in" min="0" max="5000000" step="10" value={(p.consMonthly && p.consMonthly[i]) ?? 0}
                    onValue={(v) => {
                      const cur = pRef.current.consMonthly;
                      const arr = (Array.isArray(cur) && cur.length === 12) ? cur.slice() : Array(12).fill(0);
                      arr[i] = v;
                      update({ consMonthly: arr });
                    }} />
                </div>
              ))}
            </div>
            <div className="qs-total">{tr("mo_total_yr", { v: num((p.consMonthly || []).reduce((a, b) => a + (+b || 0), 0)) })}</div>
          </div>
        )}
      </section>

      <section className="card">
        <h3>{fmt.local ? tr("elec_price_local", { u: fmt.unit }) : tr("elec_price")}</h3>
        {/* typed in the offer's currency (lei, hryvnia or euro); stored in EUR */}
        <div className="field qs-narrow"><label>{fmt.local ? tr("elec_price_local", { u: fmt.unit }) : tr("elec_price")}</label>
          {fmt.local
            ? <LocalMoneyInput eur={p.price} fmt={fmt} maxEur={PRICE_MAX_EUR} onEur={(v) => update({ price: v })} />
            : <NumInput className="input" step="0.01" min="0.01" max={PRICE_MAX_EUR} value={p.price} onValue={(v) => update({ price: v })} />}</div>
        {/* a saved price that is not a price for one kWh (lib/priceRange.js): the offer refuses it, so say so here first */}
        {!priceInRange(p.price) && <p className="warn-card" role="note" style={{ marginTop: 12 }}>{tr("elec_price_check", { max: fmt.perKwh(PRICE_MAX_EUR) })}</p>}
        {/* Moldova's day/night plan (ANRE-approved): self-consumption is mostly daytime, so it makes solar worth more; off by default */}
        {p.market === "MD" && <CheckRow on={p.tariffMode === "differentiated"} label={tr("md_tariff_diff")} sub={tr("md_tariff_diff_sub")}
          onChange={(v) => update({ tariffMode: v ? "differentiated" : "flat" })} />}
      </section>
    </div>
  );
}
