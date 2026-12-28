"use client";
// app/(app)/projects/[id]/steps/PriceStep.jsx: step 4, the price (Batch 14, 2026-12-07). The price comes from the power and the
// rates in Settings, unless the installer types their own price for this client (2026-12-20: offer_price, lib/quoteInput.js);
// the price itself is also in the band on top (OfferBand.jsx); this step takes that price,
// then holds what the client weighs it against: the payback in three cases over the years (each case's net gain, then a chart
// with its scale, redone 2026-12-08 after "it's empty"), the lender's figures, the variants to compare, the client's own loan (off unless they take one), Moldova's support
// programmes and its buy-back table, folded.
import NumInput from "../../../../../components/NumInput.jsx";
import EditorGroup from "../../../../../components/EditorGroup.jsx";
import SurplusPanel from "../../../../../components/SurplusPanel.jsx";
import SupportCard from "../../../../../components/SupportCard.jsx";
import { batteryEur } from "../../../../../lib/greenSupport.js";
import { emptyText } from "../../../../../lib/emptyValue.js";
import { dec } from "../../../../../lib/decimals.js";
import { FX } from "@voltmira/engine";
import { PaybackChart, CaseSwatch, CheckRow, LocalMoneyInput } from "./shared.jsx";
import { st } from "./text.js";

export default function PriceStep({ c }) {
  const {
    lang, tr, p, update, fmt, num, E, q, fin, disc, setDisc, eurKwh, lifetime, grants, isMD, buyback, initial,
    vatRatePct, setOption, addOption, removeOption, loanOn, setLoanOn, rateGross, priceNotKept, optFigs, clientKind, setClientKind, yrs, supportOn, nf, noSystem,
  } = c;
  // the battery is priced on its own: said, or the rate times the power does not make the total
  const batt = batteryEur({ batt: p.batt, battKwh: p.battKwh, batteryCostPerKwh: E.batteryCostPerKwh });
  const own = Number(p.offerPrice) > 0;
  const mSave = q.e.year1 / 12;
  const net = mSave - (Number(p.loan) || 0);
  const names = { pess: st("pc_pess", lang), expc: st("pc_expc", lang), opti: st("pc_opti", lang) };

  return (
    <div className="qs-cards">
      {/* the price for this client: the Settings rate by default, the installer's own price when typed (a discount, a negotiation) */}
      <section className="card" id="q-price">
        <h3>{st("price_h", lang)}</h3>
        <p className="qs-lead">{noSystem ? st("sum_empty_p", lang) : st(batt > 0 ? "myprice_pb" : "myprice_p", lang, {
          rate: `${fmt(E.costPerKw)}/kW`, kw: nf(p.kw, 2), s: fmt(rateGross - batt), k: nf(p.battKwh, 1), b: fmt(batt), x: fmt(rateGross) })}</p>
        <div className="field qs-narrow">
          <label htmlFor="qOfferPrice">{st("myprice_l", lang, { u: fmt.local ? fmt.unit : "€" })}</label>
          {fmt.local
            ? <LocalMoneyInput id="qOfferPrice" eur={own ? p.offerPrice : rateGross} fmt={fmt} dec={0} maxEur={99999999} onEur={(v) => update({ offerPrice: v })} />
            : <NumInput id="qOfferPrice" className="input" min="1" max="99999999" value={Math.round(own ? p.offerPrice : rateGross)} onValue={(v) => update({ offerPrice: v > 0 ? v : 0 })} />}
        </div>
        {own && (
          <p className="qs-lead qs-price-own">
            {st("myprice_own", lang, { r: fmt(rateGross) })}{" "}
            <button type="button" className="btn ghost sm" onClick={() => update({ offerPrice: 0 })}>{st("myprice_reset", lang)}</button>
          </p>
        )}
        {priceNotKept && <p className="qs-default-note" role="status">{st("myprice_db", lang)}</p>}
        <p className="qs-lead">{st("price_p", lang)}</p>
        {noSystem && <a className="btn ghost qs-choose" href="#sistem">{st("sum_choose", lang)}</a>}
        <a className="btn ghost sm" href="/settings?tab=calculations">{st("price_settings", lang)}</a>
      </section>

      {/* without a system there is nothing to win back, compare or finance: "0 lei, return ∞%" said nothing */}
      {!noSystem && <>
      {/* the payback in three cases: each case's net gain at the end, the chart year by year, then what a lender asks */}
      <section className="card" id="q-payback">
        <h3>{st("pay_h", lang)}</h3>
        <p className="qs-lead">{st("pay_lead", lang)}</p>
        <ul className="pc-cases">
          {[["opti", q.o], ["expc", q.e], ["pess", q.p]].map(([cls, b]) => (
            <li key={cls} className={"pc-case" + (cls === "expc" ? " is-key" : "")}>
              <span className="pc-case-n"><CaseSwatch cls={cls} />{names[cls]}</span>
              <b className={b.rows[b.rows.length - 1] < 0 ? "neg" : ""}>{fmt(b.rows[b.rows.length - 1])}</b>
              <span className="pc-case-s">{st("pay_net", lang, { h: E.horizon })}</span>
              <span className="pc-case-s">{st("pay_roi", lang, { n: b.roi == null ? "∞" : Math.round(b.roi) })}</span>
            </li>
          ))}
        </ul>
        <PaybackChart q={q} lang={lang} fmt={fmt} names={names} yearsWord={tr("years_w")} />
      </section>

      {/* up to two other versions of the offer, shown side by side to the client */}
      <section className="card" id="q-options">
        <h3>{tr("opt_title")}</h3>
        <p className="qs-lead">{tr("opt_sub")}</p>
        {p.options.map((o, i) => (
          <div key={i} className="qs-opt">
            <div className="field"><label>{tr("opt_label")}</label>
              <input className="input" value={o.label} maxLength={40} placeholder={`${tr("pp_option")} ${i + 2}`}
                onChange={(e) => setOption(i, { label: e.target.value })} /></div>
            <div className="field"><label>kWp</label>
              <input className="input" type="number" min="0" step="0.5" value={o.kw} onChange={(e) => setOption(i, { kw: +e.target.value || 0 })} /></div>
            <div className="field"><label>{tr("opt_batt")}</label>
              <input className="input" type="number" min="0" step="0.5" value={o.battKwh} onChange={(e) => setOption(i, { battKwh: +e.target.value || 0 })} /></div>
            <button type="button" className="btn ghost" onClick={() => removeOption(i)} aria-label={tr("opt_remove")}>✕</button>
            {/* the price and payback the client reads for this version, at the same rate or the same discount as the offer itself */}
            {optFigs[i] && <p className="qs-hint" style={{ flex: "1 0 100%", margin: 0 }}>{st("opt_price", lang, { v: fmt(optFigs[i].cost), y: yrs(optFigs[i].payback) })}</p>}
          </div>
        ))}
        {p.options.length < 2 && <button type="button" className="btn ghost" onClick={addOption}>+ {tr("opt_add")}</button>}
      </section>

      {/* what a business client or a lender asks once payback is not the whole question */}
      <EditorGroup id="q-bank" title={st("bank_h", lang)} summary={st("bank_s", lang)} used={false}>
        <div className="qs-sub">
          <div className="fin-metrics">
            <div className="fm"><b>{fmt(lifetime)}</b><span>{tr("cb_life")}, {E.horizon} {tr("years_w")}</span></div>
            {grants > 0 && <div className="fm"><b>{fmt(grants)}</b><span>{tr("cb_grants")}</span></div>}
            <div className="fm"><b>{fmt(fin.npv)}</b><span>{tr("m_npv")} @ {dec(disc, 0, lang)}%</span></div>
            <div className="fm"><b>{fin.irr == null ? emptyText(lang) : dec(fin.irr * 100, 1, lang) + "%"}</b><span>{tr("m_irr")}</span></div>
            <div className="fm"><b>{eurKwh(fin.lcoe)}</b><span>{tr("m_lcoe")}, {tr("m_vs_price")} {eurKwh(Number(p.price) || 0)}</span></div>
          </div>
          <label className="disc-row">
            {tr("m_disc")}<output>{dec(disc, 1, lang)}%</output>
            <input type="range" min="3" max="12" step="0.5" value={disc} style={{ "--fill": ((disc - 3) / 9) * 100 + "%" }}
              onChange={(e) => setDisc(+e.target.value)} />
          </label>
        </div>
      </EditorGroup>

      {/* the client's own loan: off unless they take one; the payment is real, never a default */}
      <EditorGroup id="q-loan" title={tr("financing")} summary={st("loan_s", lang)} used={loanOn}>
        <div className="qs-sub">
        <CheckRow on={loanOn} label={st("loan_q", lang)} sub={st("loan_sub", lang)}
          onChange={(v) => { setLoanOn(v); if (!v) update({ loan: 0 }); }} />
        {loanOn && (
          <>
            <div className="field qs-narrow" style={{ marginTop: 12 }}>
              <label>{st("loan_amount", lang, { u: fmt.local ? fmt.unit : "€" })}</label>
              {fmt.local
                ? <LocalMoneyInput eur={p.loan || 0} fmt={fmt} dec={0} allowZero onEur={(v) => update({ loan: v })} />
                : <NumInput className="input" min="0" max="1000000" value={p.loan} onValue={(v) => update({ loan: v })} />}
            </div>
            {Number(p.loan) > 0 && (
              <div className={`verdict ${net >= 0 ? "good" : "bad"}`}>{net >= 0 ? tr("save_pos", { x: fmt(net) }) : tr("save_neg")}</div>
            )}
          </>
        )}
        </div>
      </EditorGroup>

      {/* what programmes may pay for part of this job (Moldova); the offer shows the same, frozen on the day it is
          sent, so it is here only while the offer shows it (lib/offerSwitches.js) */}
      {isMD && supportOn && (
        <SupportCard projectId={initial.id} lang={lang} market={p.market} costEur={q.e.grossCost}
          batteryEur={batteryEur({ batt: p.batt, battKwh: p.battKwh, batteryCostPerKwh: E.batteryCostPerKwh })}
          vatRatePct={vatRatePct} fx={E.fx} initialKind={clientKind ?? null} onKind={setClientKind} initialProfile={initial.client_profile ?? null} />
      )}

      {/* the buy-back price month by month; the battery's share of it is in the System step's battery fold, said once */}
      {isMD && (
        <EditorGroup id="q-surplus" title={st("surplus_h", lang)} summary={st("surplus_s", lang)} used={false}>
          <SurplusPanel lang={lang} buyback={buyback} prodKwh={q.e.prod0} selfRatio={q.e.self} energy={q.e.energy} mdlPerEur={FX.MDL}
            money={fmt} num={num} className="qs-sub" showSpread={false} />
        </EditorGroup>
      )}
      </>}
    </div>
  );
}
