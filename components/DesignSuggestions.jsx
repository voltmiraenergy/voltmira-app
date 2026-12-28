"use client";
// components/DesignSuggestions.jsx — every inverter that could serve this
// array, compared side by side, instead of the one already sitting in the BOM.
//
// The comparison itself (lib/inverterOptions.js) reports two real, computable
// numbers per candidate: the nominal power ratio (DC/AC) and "energy capture"
// — the honest analogue of a black-box "profitability" score, spelled out as
// what it actually is: the share of the array's output this combination
// doesn't clip away. Picking a row replaces the BOM's inverter line; nothing
// here writes to the BOM on its own.
import { useMemo, useState } from "react";
import { designCheck } from "../lib/designCheck.js";
import { inverterOptions } from "../lib/inverterOptions.js";
import { dec } from "../lib/decimals.js";
import { kwUnit } from "../app/p/[code]/text.js";

const t3 = (lang, ro, en, ru, uk) => (lang === "en" ? en : lang === "ru" ? ru : lang === "uk" ? (uk ?? en) : ro);

/**
 * @param {Array}  bom        current bill of materials (reads the panel line
 *   for the array's real DC power; falls back to `kw` with no BOM)
 * @param {number} kw, battKwh, phases   same inputs DesignChecks takes
 * @param {(row:{inverter,count,acKw,dcac,capturePct,hybrid})=>void} onApply
 */
export default function DesignSuggestions({ lang, bom, kw, battKwh, phases, market, onApply, className = "card" }) {
  const [open, setOpen] = useState(false);
  const d = useMemo(() => designCheck({ bom, kw, battKwh, phases, market }), [bom, kw, battKwh, phases, market]);
  const rows = useMemo(
    () => inverterOptions({ dcKw: d.dcKw, phases: d.ph, wantHybrid: battKwh > 0 }),
    [d.dcKw, d.ph, battKwh],
  );

  if (!open) {
    // Same card frame as the open state (and everything else on this page) —
    // a bare button sitting directly on the page background, between two
    // cards, read as a stray control rather than part of the flow.
    return (
      <section className={className + " ds-closed"}>
        <button type="button" className="btn ghost sm ds-trigger qb-expand" onClick={() => setOpen(true)}>
          {t3(lang, "Sugestii de proiectare: compară invertoare", "Design suggestions: compare inverters", "Варианты дизайна: сравнить инверторы", "Варіанти дизайну: порівняти інвертори")}
        </button>
      </section>
    );
  }

  // the figures' names: once in the table's head, and beside each figure when the card is too narrow for a table
  const L = {
    units: t3(lang, "Buc.", "Units", "Шт.", "Шт."),
    ratio: t3(lang, "Raport putere", "Power ratio", "Коэфф. мощности", "Коеф. потужності"),
    capture: t3(lang, "Captură energetică", "Energy capture", "Захват энергии", "Захоплення енергії"),
    ac: t3(lang, "Putere AC", "AC power", "Мощность AC", "Потужність AC"),
  };

  return (
    <section className={className + " ds-panel"}>
      <div className="ds-head">
        <h3 style={{ margin: 0 }}>{t3(lang, "Sugestii de proiectare", "Design suggestions", "Варианты дизайна", "Варіанти дизайну")}</h3>
        <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>
          {t3(lang, "Închide", "Close", "Закрыть", "Закрити")}
        </button>
      </div>
      <p className="ds-lead">
        {t3(lang,
          `Fiecare combinație de invertoare care poate deservi acest sistem de ${dec(d.dcKw, 1, lang)} kWp, nu doar cea aleasă acum. „Captură energetică” arată cât din producție NU se pierde prin limitare, nu o estimare de profitabilitate.`,
          `Every inverter combination that can serve this ${dec(d.dcKw, 1, lang)} kWp array, not just the one currently picked. "Energy capture" is how much of the output ISN'T lost to clipping, not a profitability estimate.`,
          `Все комбинации инверторов для этого массива ${dec(d.dcKw, 1, lang)} кВт. «Захват энергии»: доля выработки, не потерянная на ограничении, а не оценка доходности.`, `Усі комбінації інверторів, які підходять для цього масиву ${dec(d.dcKw, 1, lang)} кВтп, а не лише вибрана зараз. «Захоплення енергії» це частка генерації, яка НЕ втрачається на обмеженні, а не оцінка прибутковості.`)}
      </p>

      {rows.length === 0 ? (
        <div className="ds-empty">
          {t3(lang, "Niciun invertor din baza de date nu se potrivește cu această putere și acest număr de faze.", "No inverter in the database fits this size/phase.", "В базе нет подходящего инвертора для этой мощности/фазы.", "У базі немає інвертора, що підходить для цієї потужності/фази.")}
        </div>
      ) : (
        <div className="ds-scroll">
          <table className="ds-table"><tbody>
            <tr className="ds-hrow">
              <th>{t3(lang, "Invertor", "Inverter", "Инвертор", "Інвертор")}</th>
              <th>{L.units}</th>
              <th>{L.ratio}</th>
              <th>{L.capture}</th>
              <th>{L.ac}</th>
              <th aria-hidden="true"></th>
            </tr>
            {rows.map((r, i) => (
              <tr key={i} className={r.clipPct > 8 ? "warn" : ""}>
                <td className="ds-name">
                  <b>{r.inverter.brand} {r.inverter.model}</b>
                  {r.hybrid && <span className="ds-tag">{t3(lang, "hibrid", "hybrid", "гибридный", "гібридний")}</span>}
                </td>
                <td data-l={L.units}>× {r.count}</td>
                <td data-l={L.ratio}>{Math.round(r.dcac * 100)}%</td>
                <td data-l={L.capture} className="ds-cap">
                  <span className="ds-bar"><i style={{ width: r.capturePct + "%" }} /></span>
                  {r.capturePct}%
                </td>
                <td data-l={L.ac}>{dec(r.acKw, 2, lang)} {kwUnit(lang)}</td>
                <td className="ds-act">
                  <button type="button" className="btn primary sm" onClick={() => { onApply(r); setOpen(false); }}>
                    {t3(lang, "Aplică", "Apply", "Применить", "Застосувати")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody></table>
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        .ds-trigger{width:100%}
        .ds-panel{margin-top:10px}
        .ds-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
        .ds-lead{font-size:12px;color:var(--muted);margin:0 0 12px;max-width:74ch;line-height:1.55}
        .ds-empty{font-size:12.5px;color:var(--muted);padding:12px;text-align:center;
          background:var(--paper);border:1px dashed var(--line);border-radius:0}
        .ds-scroll{overflow-x:auto;container:ds / inline-size}
        .ds-table{width:100%;border-collapse:collapse;font-size:12.5px;white-space:nowrap}
        .ds-table th{text-align:left;font-size:12.5px;letter-spacing:0;
          color:var(--muted);padding:6px 9px;border-bottom:1px solid var(--line)}
        .ds-table td{padding:8px 9px;border-bottom:1px solid var(--line);vertical-align:middle;color:var(--ink)}
        .ds-table tr.warn td{background:var(--amber-tint)}
        .ds-tag{margin-left:6px;font-size:12.5px;font-weight:700;letter-spacing:0;
          color:var(--green);background:var(--green-tint);border-radius:0;padding:2px 6px}
        .ds-bar{display:inline-block;width:46px;height:6px;background:var(--line);border-radius:0;
          overflow:hidden;vertical-align:middle;margin-right:6px}
        .ds-bar i{display:block;height:100%;background:var(--green)}
        /* a narrow card: each inverter is a block, its name and button first, then its four figures with their names */
        @container ds (max-width:700px){
          .ds-table,.ds-table tbody{display:block}
          .ds-table .ds-hrow{display:none}
          .ds-table tr{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;padding:14px 0;border-bottom:1px solid var(--line)}
          .ds-table tr.warn{background:var(--amber-tint);padding-inline:10px}
          .ds-table tr:last-child{border-bottom:0;padding-bottom:2px}
          .ds-table td,.ds-table tr.warn td{display:block;padding:0;border:0;background:none;min-width:0;white-space:normal}
          .ds-table .ds-name{flex:1 1 calc(100% - 130px);font-size:13.5px;line-height:1.4}
          .ds-table .ds-act{order:1;flex:none;margin-left:auto}
          .ds-table td[data-l]{order:2;flex:1 1 16%;align-self:flex-end;font-variant-numeric:tabular-nums}
          .ds-table td.ds-cap{flex-basis:30%}
          .ds-table td[data-l]::before{content:attr(data-l);display:block;margin-bottom:2px;font-size:11.5px;line-height:1.3;color:var(--muted)}
          .ds-bar{width:30px}
        }
      ` }} />
    </section>
  );
}
