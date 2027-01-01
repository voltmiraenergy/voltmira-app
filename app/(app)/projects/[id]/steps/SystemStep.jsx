"use client";
// app/(app)/projects/[id]/steps/SystemStep.jsx: step 3, the system (Batch 14, 2026-12-07). Each thing is set in one place:
//   the power comes from the panels (lib/panelSizing.js): their count times their rating, with a target box that sets the count;
//     with no panel chosen yet it is typed, as before;
//   the equipment list (components/BomCard.jsx) holds the makes, models, counts and the installer's costs;
//   the battery is one control: none, or a capacity, with the suggestion for this client beside it (its curve folded below);
//   the production's source (PVGIS for the address), whether the design can be built (components/DesignChecks.jsx), the other
//   inverters that fit, Ukraine's outage plan and the structural loads, the last three folded until used.
// The figures these produce (price, payback, margin) are in the band on top (OfferBand.jsx), once; what the system makes in a year and
// how much of it the home uses are here, with where the production comes from.
import { useMemo } from "react";
import { Minus, Plus } from "lucide-react";
import NumInput from "../../../../../components/NumInput.jsx";
import BomCard from "../../../../../components/BomCard.jsx";
import DesignChecks from "../../../../../components/DesignChecks.jsx";
import DesignSuggestions from "../../../../../components/DesignSuggestions.jsx";
import StructuralLoads from "../../../../../components/StructuralLoads.jsx";
import BatterySizingPanel from "../../../../../components/BatterySizingPanel.jsx";
import EditorGroup from "../../../../../components/EditorGroup.jsx";
import UaPanel from "../../../../../components/UaPanel.jsx";
import { batterySweep } from "../../../../../lib/quoteAnalysis.js";
import { dec } from "../../../../../lib/decimals.js";
import { kwUnit, kwhUnit } from "../../../../p/[code]/text.js";
import { FX, creditsAtRetail, romanianExport } from "@voltmira/engine";
import { Qi } from "./shared.jsx";
import { st } from "./text.js";

export default function SystemStep({ c }) {
  const {
    lang, tr, p, update, fmt, E, q, catalog, canEditTechnical, consEff, mkt, isMD, isUA, buyback, sweepBase,
    applyInverterChoice, fetchPVGIS, pvgisBusy, mainPlane, oversize, suggestKw, eurKwh, prosumerWarn, prosumerLimitKw,
    coverage, num, feedEur, pvgisDown, pp, follow, setBom, setTarget, setTypedKw, setPanelQty, takePanels, KW_MIN, KW_MAX, noSystem,
  } = c;
  const battKwh = p.batt ? (Number(p.battKwh) || 0) : 0;
  const fromPanels = !!(pp && pp.known && follow);
  const kwFill = Math.max(0, ((p.kw - KW_MIN) / (KW_MAX - KW_MIN)) * 100);
  // a new quote opens with no system (0 kW): the step offers the size the consumption points to, rounded to half a kW
  const startKw = Math.min(KW_MAX, Math.max(KW_MIN, Math.round((Number(suggestKw) || 0) * 2) / 2));
  // the battery that pays best for this client: the same sweep the curve below draws (lib/quoteAnalysis.js)
  const sweep = useMemo(() => batterySweep(sweepBase, E, battKwh), [sweepBase, E, battKwh]);
  const showApply = sweep.paysOff && (!p.batt || Math.abs(battKwh - sweep.knee) >= 0.25);
  // Romania: what a kWh sent out is credited at, read from the price on this quote, and what a kWh kept for the evening earns over it (lei)
  const roPrices = p.market === "RO" && !creditsAtRetail("RO", E) ? romanianExport(p.price, E) : null;
  const fxRon = Number(E?.fx?.RON) > 0 ? Number(E.fx.RON) : FX.RON;
  const roSpread = roPrices ? { retailMdl: (Number(p.price) || 0) * fxRon, buybackMdl: roPrices.credit * fxRon, spreadMdl: ((Number(p.price) || 0) - roPrices.credit) * fxRon } : null;
  const battCost = battKwh * (Number(E.batteryCostPerKwh) || 500);
  // with panels on two lines a step by one would have to guess which: there the list below says how many of each
  const oneLine = canEditTechnical && pp?.lines?.length === 1;
  const main = pp?.lines?.length ? pp.lines.reduce((a, b) => (b.qty * b.watt > a.qty * a.watt ? b : a), pp.lines[0]) : null;

  const bomProps = { lang, bom: p.bom, catalog, kw: p.kw, battKwh, quotePrice: q.e.grossCost, money: fmt, materialsOnly: true,
    title: st("equip_h", lang) };

  const hasSystem = Number(p.kw) > 0 || (p.bom || []).some((l) => l.kind === "panel");
  return (
    <div className="qs-cards">
      {/* the system's power: from the panels once the list names them */}
      <section className="card" id="q-power">
        <h3>{st("pw_h", lang)}</h3>
        {noSystem && !fromPanels && (
          <p className="qs-empty-sys" role="status">{st("pw_empty", lang)}
            {suggestKw > 0 && <>{" "}<button type="button" className="btn ghost sm" onClick={() => setTypedKw(startKw)}>{st("pw_start", lang, { kw: dec(startKw, 1, lang) })}</button></>}
          </p>
        )}
        {fromPanels ? (
          // the power itself is the box's value: the box sets the panel count, the two buttons move it by one panel
          <>
            <div className="field"><label htmlFor="qPower">{st("pw_target", lang)}</label>
              <div className="qs-kw">
                <button type="button" onClick={() => setPanelQty(pp.count - 1)} disabled={!oneLine || pp.count <= 1} aria-label={st("pw_less", lang)}><Minus size={20} aria-hidden="true" /></button>
                <NumInput id="qPower" className="input" inputMode="decimal" step="0.1" min="0.3" max={KW_MAX} value={p.kw} onValue={setTarget} />
                <button type="button" onClick={() => setPanelQty(pp.count + 1)} disabled={!oneLine} aria-label={st("pw_more", lang)}><Plus size={20} aria-hidden="true" /></button>
              </div></div>
            <p className="qs-hint">{st("pw_from", lang, { n: pp.count, w: main.watt })}. {st("pw_target_sub", lang)}</p>
          </>
        ) : (
          <>
            <div className="field">
              <label>{st("pw_typed", lang)}<output>{dec(p.kw, 1, lang)} {kwUnit(lang)}</output></label>
              <div className="slider-row">
                <input type="range" min={KW_MIN} max={KW_MAX} step="0.5" value={p.kw} style={{ "--fill": kwFill + "%" }}
                  aria-label={st("pw_typed", lang)} aria-valuemin={KW_MIN} aria-valuemax={KW_MAX} aria-valuenow={p.kw}
                  onChange={(e) => setTypedKw(+e.target.value)} />
                <NumInput className="slider-num" inputMode="decimal" step="0.1" min={KW_MIN} max={KW_MAX} aria-label={st("pw_typed", lang)} value={p.kw} onValue={setTypedKw} />
              </div>
            </div>
            <p className="qs-hint">
              {pp && pp.known
                ? <>{st("pw_kept", lang, { kw: dec(p.kw, 2, lang), kwp: dec(pp.kwp, 2, lang) })} <button type="button" className="qsum-link" onClick={takePanels}>{st("pw_follow", lang, { kwp: dec(pp.kwp, 2, lang) })}</button></>
                : pp ? st("pw_unknown", lang) : st("pw_pick_panel", lang)}
            </p>
          </>
        )}
        {prosumerWarn && <div className="warn-card" style={{ marginTop: 12 }}>{tr("prosumer_warn", { n: prosumerLimitKw })}</div>}
      </section>

      {/* the equipment: makes, models, counts, the installer's costs; read-only for a role that may not change it (lib/rbac.js;
          the database trigger is the real guard) */}
      {canEditTechnical ? (
        <BomCard {...bomProps} onChange={setBom} />
      ) : (
        <div style={{ position: "relative" }}>
          <div style={{ position: "absolute", inset: 0, zIndex: 1, cursor: "not-allowed" }} title={tr("ed_readonly_bom")} />
          <div style={{ opacity: .55, pointerEvents: "none" }}><BomCard {...bomProps} onChange={() => {}} /></div>
          <div className="set-note" style={{ marginTop: 6 }}>{tr("ed_readonly_bom")}</div>
        </div>
      )}

      {/* the battery: one control, with the suggestion for this client beside it */}
      <section className="card" id="battery">
        <h3>{st("batt_h", lang)}</h3>
        <div className="seg2" role="group" aria-label={st("batt_h", lang)}>
          <button type="button" className={!p.batt ? "on" : ""} aria-pressed={!p.batt} onClick={() => update({ batt: false })}>{st("batt_none", lang)}</button>
          <button type="button" className={p.batt ? "on" : ""} aria-pressed={!!p.batt} onClick={() => update({ batt: true, battKwh: Number(p.battKwh) > 0 ? p.battKwh : (sweep.earns ? sweep.knee : 5) })}>{st("batt_with", lang)}</button>
        </div>
        {p.batt && (
          <div className="field qs-batt">
            <label>{st("batt_cap", lang)}</label>
            <div className="qs-batt-row">
              <NumInput className="input" min="0" max="5000" step="0.5" style={{ width: 120 }} value={p.battKwh} onValue={(v) => update({ battKwh: v })} />
              <span>kWh</span>
              <span className="qs-hint">{st("batt_cost", lang, { v: fmt(battCost) })}</span>
            </div>
          </div>
        )}
        {/* with no system chosen there is nothing to advise on: an empty quote said a battery does not pay for this client */}
        {hasSystem && <><p className="qs-rec">
          {sweep.paysOff ? st("batt_rec", lang, { v: dec(sweep.knee, 1, lang), y: dec(sweep.kneeYears, 0, lang) })
            : sweep.earns ? st("batt_rec_long", lang, { v: dec(sweep.knee, 1, lang), y: dec(sweep.kneeYears, 0, lang) }) : st("batt_rec_none", lang)}
          {showApply && <button type="button" className="btn ghost sm" onClick={() => update({ batt: sweep.knee > 0, battKwh: sweep.knee })}>{st("batt_apply", lang)}</button>}
        </p>
        <EditorGroup id="q-batt-why" title={st("batt_why", lang)} summary={st("batt_why_s", lang)} used={false}>
          {/* the curve and its figures only: the one "Apply" is the line above */}
          <BatterySizingPanel lang={lang} base={sweepBase} E={E} battKwh={battKwh} className="qs-sub"
            money={fmt} spread={isMD ? buyback.spread : roSpread} netMetering={creditsAtRetail(p.market, E)} />
        </EditorGroup></>}
      </section>

      {/* where the production comes from */}
      <section className="card" id="q-prod">
        <h3>{st("prod_h", lang)}</h3>
        {!noSystem && (
          <dl className="qs-prod">
            <div><dt>{st("sum_prod", lang)}</dt><dd>{num(q.e.prod0)} {kwhUnit(lang)}</dd><dd className="s">{st(p.yieldOverride ? "sum_prod_pvgis" : "sum_prod_default", lang)}</dd></div>
            <div><dt>{st("sum_self", lang)}</dt><dd>{Math.round(q.e.self * 100)}%</dd>{consEff > 0 ? <dd className="s">{st("sum_cover", lang, { n: Math.round(coverage * 100) })}</dd> : null}</div>
          </dl>
        )}
        <div className="qb-tools">
          <button type="button" className={"qb-tool" + (p.yieldOverride ? " done" : "")} onClick={fetchPVGIS} disabled={pvgisBusy} aria-busy={pvgisBusy}>
            <span className="qb-tool-ic"><Qi d={p.yieldOverride ? "check" : "sun"} size={17} /></span>
            <span className="qb-tool-tx">
              <b>{pvgisBusy ? tr("pvgis_fetching") : p.yieldOverride ? tr("qb_pvgis_done", { n: dec(Math.round(p.yieldOverride), 0, lang) }) : tr("pvgis_use")}</b>
              <small>{p.yieldOverride ? tr("qb_pvgis_again") : tr("qb_tool_pvgis_sub")}</small>
            </span>
            <Qi d="chev" size={15} />
          </button>
        </div>
        {/* the solar service does not answer: said, instead of an estimate that looks like any other */}
        {pvgisDown && !p.yieldOverride && <p className="qs-default-note" role="status">{st("pvgis_down", lang)}</p>}
        {p.yieldOverride && (
          <p className="qs-hint">{tr("pvgis_src")}{Array.isArray(p.monthlyYieldShape) && p.monthlyYieldShape.length === 12 ? ", " + tr("pvgis_monthly") : ""}</p>
        )}
        {/* installer-side only: an array far larger than the home's use earns the export price on most of what it makes */}
        {oversize > 1.8 && (
          <div className="warn-card" style={{ marginTop: 12 }}>
            {tr("oversize_warn", { x: oversize < 10 ? dec(oversize, 1, lang) : Math.round(oversize), p: Math.round((1 - q.e.self) * 100), fe: eurKwh(feedEur || (roPrices ? roPrices.credit : mkt.feed)), pr: eurKwh(Number(p.price) || 0) })}
            {suggestKw > 0 ? " " + tr("oversize_hint", { kw: dec(suggestKw, 1, lang) }) : ""}
          </div>
        )}
      </section>

      {/* whether it can be built, on the equipment actually in the list */}
      {/* each fixable row carries its fix: the exact model confirmed, the inverter count, the panel count, the roof designed on
          its own; only for whoever may change the equipment */}
      {/* nor anything to check: an empty quote read "every check passes" on a made-up panel */}
      {hasSystem && <DesignChecks fold lang={lang} bom={p.bom} kw={p.kw} battKwh={battKwh} consKwh={consEff} market={p.market} siteDesign={p.siteDesign} onOpenRoof={c.openDesigner}
        {...(canEditTechnical ? { onDesignRoof: c.designRoof, onSetModel: c.setLineModel, onSetInverterQty: c.setInverterQty, onSetPanelQty: c.setPanelQty } : {})} />}

      {/* the other inverters that fit these panels: folded by itself until opened; picking one replaces the list's inverter */}
      {hasSystem && <DesignSuggestions lang={lang} bom={p.bom} kw={p.kw} battKwh={battKwh} market={p.market} onApply={applyInverterChoice} />}

      {isUA && (
        <EditorGroup id="q-ua" title={st("ua_h", lang)} summary={tr("grp_energy_s")} used>
          <UaPanel lang={lang} kw={Number(p.kw) || 0} battKwh={battKwh} plan={p.uaPlan} onPlan={(uaPlan) => update({ uaPlan })}
            onApplyBattery={(kwh) => update({ batt: true, battKwh: kwh })} costEur={q.e.cost}
            fxUah={Number(E?.fx?.UAH) || FX.UAH} fitUah={Number(E?.uaFitUah) || 6.1331} afterUah={Number(E?.uaFeedAfterUah) || 2.5} money={fmt} />
        </EditorGroup>
      )}

      {/* snow and wind on the roof, for the mounting: folded by itself until opened */}
      <StructuralLoads lang={lang} roofPitchDeg={mainPlane?.tiltDeg} />
    </div>
  );
}
