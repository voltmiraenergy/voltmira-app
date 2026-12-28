"use client";
// components/SurplusPanel.jsx — what the exported surplus is actually worth,
// from the operator's published monthly buy-back table.
//
// Shared by the real project editor and Studio so both quote the same price.
// Moldova only: RO's net metering credits exports 1:1 at retail, so there is no
// separate buy-back price to weight.
import { useMemo } from "react";
import { SOLAR_SEASON } from "@voltmira/engine";
import {
  latestSeasonalMdl, weightedExportPriceMdl, weightedExportPriceEur, flatAverageMdl,
  annualAverages, storageSpreadMdl, BUYBACK_SOURCE,
} from "../lib/prosumerPrice.js";
import { surplusRevenue } from "../lib/quoteAnalysis.js";
import { dec } from "../lib/decimals.js";

const t3 = (lang, ro, en, ru, uk) => (lang === "en" ? en : lang === "ru" ? ru : lang === "uk" ? (uk ?? en) : ro);

/** Everything the panel needs, so a host can also use the numbers on their own. */
export function useBuyback(retailEur, mdlPerEur) {
  return useMemo(() => ({
    seasonal: latestSeasonalMdl(),
    weightedMdl: weightedExportPriceMdl(SOLAR_SEASON),
    weightedEur: weightedExportPriceEur(SOLAR_SEASON, mdlPerEur),
    flatMdl: flatAverageMdl(),
    years: annualAverages(),
    spread: storageSpreadMdl((Number(retailEur) || 0) * mdlPerEur, SOLAR_SEASON),
  }), [retailEur, mdlPerEur]);
}

// The operator's published monthly price as bars, with the shape of when a PV
// system actually exports drawn behind it. The two point opposite ways — the
// price is lowest in the months that produce the most surplus — and that gap is
// exactly why the weighted average (dashed) is the number that belongs in an offer.
const MONTHS = {
  ro: ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "noi", "dec"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  ru: ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"],
  uk: ["січ", "лют", "бер", "кві", "тра", "чер", "лип", "сер", "вер", "жов", "лис", "гру"],
};

function BuybackChart({ seasonal, weights, weighted, months, lang, narrow = false }) {
  // PADR holds the weighted-average callout outside the plot, so it can never
  // land on a bar's own value label.
  // narrow: the phone drawing. 700 units on a 350 px screen shrank the words to about 4 px; there the average's name is in the key.
  const [W, H, PADL, PADR, PADT, PADB] = narrow ? [360, 236, 18, 4, 18, 78] : [700, 226, 34, 92, 20, 50];
  const FS = narrow ? 10.5 : 11, mName = H - PADB + (narrow ? 15 : 18), key1 = narrow ? H - 44 : H - 8, key2 = narrow ? H - 26 : H - 8, x2 = narrow ? PADL : PADL + 200;
  const vals = seasonal.filter((v) => v != null);
  const maxP = (Math.max(...vals, weighted) || 1) * 1.14;
  const bw = (W - PADL - PADR) / 12;
  const Y = (v) => PADT + (1 - v / maxP) * (H - PADT - PADB);
  const base = Y(0);
  const maxW = Math.max(...weights) || 1;
  // the surplus shape is a shape, not a second value axis: it fills from the
  // baseline up to at most 78% of the plot, behind the bars.
  const SY = (w) => base - (w / maxW) * (base - PADT) * 0.78;
  const shape = weights.map((w, i) => (i ? "L" : "M") + (PADL + bw * (i + 0.5)).toFixed(1) + " " + SY(w).toFixed(1)).join(" ");
  const ticks = [1, 2, 3, 4].filter((v) => v < maxP);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className={narrow ? "sp-cn" : "sp-cw"} style={{ maxWidth: 700 }} role="img"
      aria-label={t3(lang, "Preț lunar de răscumpărare vs. lunile în care sistemul exportă surplus", "Monthly buy-back price against the months the system exports surplus", "Ежемесячная цена выкупа и месяцы, когда система отдаёт излишек", "Щомісячна ціна викупу й місяці, коли система віддає надлишок")}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={PADL} y1={Y(v)} x2={W - PADR} y2={Y(v)} stroke="var(--line)" strokeWidth="1" strokeDasharray="2 4" />
          <text x={PADL - 6} y={Y(v) + 3} textAnchor="end" fontSize={FS} fill="var(--muted)">{v}</text>
        </g>
      ))}
      <path d={`${shape} L ${(PADL + bw * 11.5).toFixed(1)} ${base} L ${(PADL + bw * 0.5).toFixed(1)} ${base} Z`}
        fill="var(--amber)" opacity=".2" />
      <path d={shape} fill="none" stroke="var(--amber)" strokeWidth="1.6" opacity=".85" />
      {seasonal.map((p, i) => {
        if (p == null) return null;
        const x = PADL + bw * i + bw * 0.2;
        return (
          <rect key={i} x={x} y={Y(p)} width={bw * 0.6} height={Math.max(1, base - Y(p))} rx="2.5" fill="var(--green)" opacity=".86" />
        );
      })}
      <line x1={PADL} y1={Y(weighted)} x2={W - PADR + (narrow ? 0 : 6)} y2={Y(weighted)} stroke="var(--ink)" strokeWidth="1.4" strokeDasharray="5 3" />
      {/* the values go on last, with an edge in the page's colour, so the average line never strikes one through */}
      {seasonal.map((p, i) => p == null ? null : (
        <text key={i} x={PADL + bw * (i + 0.5)} y={Y(p) - 4} textAnchor="middle" fontSize={FS} fontWeight="700" fill="var(--green)"
          stroke="var(--paper-2)" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke">{dec(p, 2, lang)}</text>
      ))}
      {!narrow && <text x={W - PADR + 10} y={Y(weighted) - 1} fontSize="12.5" fontWeight="700" fill="var(--ink)">{dec(weighted, 2, lang)} lei</text>}
      {!narrow && <text x={W - PADR + 10} y={Y(weighted) + 13} fontSize={FS} fill="var(--muted)">{t3(lang, "ponderat", "weighted", "взвеш.", "зваж.")}</text>}
      {narrow && <line x1={PADL - 1} y1={H - 12} x2={PADL + 10} y2={H - 12} stroke="var(--ink)" strokeWidth="1.6" strokeDasharray="4 2.5" />}
      {narrow && <text x={PADL + 15} y={H - 8} fontSize={FS} fill="var(--muted)">{dec(weighted, 2, lang)} lei, {t3(lang, "media ponderată cu surplusul", "the surplus-weighted average", "среднее, взвешенное по излишку", "середнє, зважене за надлишком")}</text>}
      <line x1={PADL} y1={base} x2={W - PADR} y2={base} stroke="var(--line)" strokeWidth="1" />
      {months.map((m, i) => (
        <text key={m} x={PADL + bw * (i + 0.5)} y={mName} textAnchor="middle" fontSize={FS} fill="var(--muted)">{m}</text>
      ))}
      <rect x={PADL} y={key1 - 8} width="9" height="9" rx="2" fill="var(--green)" opacity=".86" />
      <text x={PADL + 15} y={key1} fontSize={FS} fill="var(--muted)">
        {t3(lang, "lei/kWh plătiți de operator", "lei/kWh paid by the operator", "лей/кВт·ч платит оператор", "лей/кВт·год платить оператор")}</text>
      <rect x={x2} y={key2 - 8} width="9" height="9" rx="2" fill="var(--amber)" opacity=".45" />
      <text x={x2 + 15} y={key2} fontSize={FS} fill="var(--muted)">
        {t3(lang, "când sistemul exportă surplus", "when the system exports surplus", "когда система отдаёт излишек", "коли система віддає надлишок")}</text>
    </svg>
  );
}

/**
 * @param {object} buyback  from useBuyback()
 * @param {number} prodKwh  year-1 production
 * @param {number} selfRatio  share of production self-consumed
 * @param {number} mdlPerEur
 * @param {object} [energy]  the engine's first year (simulate().energy): the surplus month by month
 * @param {(e:number)=>string} money  the host's own EUR formatter
 * @param {(n:number)=>string} num    the host's own integer formatter
 */
// showSpread: the stored-versus-sold line; the offer editor leaves it out (Batch 14), because its battery panel already says it
export default function SurplusPanel({ lang, buyback, prodKwh, selfRatio, mdlPerEur, money, num, className = "card", showSpread = true, energy = null }) {
  const surplus = useMemo(
    () => surplusRevenue(prodKwh, selfRatio, mdlPerEur, null, energy?.months ? energy.months.map((m) => m.exported) : null),
    [prodKwh, selfRatio, mdlPerEur, energy]);
  const months = MONTHS[lang] || MONTHS.ro;

  return (
    <section className={className}>
      <div className="sp-head">
        <h3 style={{ margin: 0, flex: 1 }}>{t3(lang, "Vânzarea surplusului", "Selling the surplus", "Продажа излишка", "Продаж надлишку")}</h3>
        <span className="sp-src"><b>{BUYBACK_SOURCE.operator}</b>: {t3(lang, BUYBACK_SOURCE.label.ro, BUYBACK_SOURCE.label.en, BUYBACK_SOURCE.label.ru, BUYBACK_SOURCE.label.uk)}</span>
      </div>
      <p className="sp-lead">
        {t3(lang,
          "Prețul de răscumpărare nu e o constantă: variază lună de lună și e cel mai mic exact primăvara-vara, când sistemul produce cel mai mult surplus. De asta prețul corect de pus în ofertă e media ponderată cu surplusul, nu media anuală simplă.",
          "The buy-back price isn't a constant: it moves month to month, and it's lowest in exactly the spring and summer months when a PV system exports most. So the right figure for an offer is the surplus-weighted average, not the plain yearly mean.",
          "Цена выкупа не постоянна: она меняется помесячно и ниже всего именно весной и летом, когда система отдаёт больше всего излишка. Поэтому в расчёт идёт средневзвешенная по излишку, а не простое годовое среднее.", "Ціна викупу не стала: вона змінюється щомісяця й найнижча саме навесні та влітку, коли система віддає найбільше надлишку. Тому в розрахунок іде середньозважена за надлишком, а не просте річне середнє.")}
      </p>

      <BuybackChart lang={lang} seasonal={buyback.seasonal} weights={SOLAR_SEASON} weighted={buyback.weightedMdl} months={months} />
      <BuybackChart narrow lang={lang} seasonal={buyback.seasonal} weights={SOLAR_SEASON} weighted={buyback.weightedMdl} months={months} />

      <div className="sp-metrics">
        <div className="sp-m good"><b>{dec(buyback.weightedMdl, 2, lang)} lei</b><span>{t3(lang, "preț ponderat cu surplusul, /kWh", "surplus-weighted price, /kWh", "взвеш. цена, /кВт·ч", "зваж. ціна, /кВт·год")}</span></div>
        <div className="sp-m"><b>{dec(buyback.flatMdl, 2, lang)} lei</b><span>{t3(lang, "medie calendaristică simplă", "plain calendar average", "простое среднее", "просте середнє")}</span></div>
        <div className="sp-m"><b>{num(surplus.totalKwh)} kWh</b><span>{t3(lang, "surplus exportat / an", "surplus exported / yr", "излишек за год", "надлишок за рік")}</span></div>
        <div className="sp-m good"><b>{num(surplus.mdl)} lei</b><span>{t3(lang, "venit din surplus / an", "surplus revenue / yr", "доход с излишка / год", "дохід із надлишку / рік")}</span></div>
      </div>

      {showSpread && (
      <div className="sp-spread">
        <b>{dec(buyback.spread.spreadMdl, 2, lang)} lei</b>
        <span>
          {t3(lang,
            `este cât valorează un kWh STOCAT, nu vândut: ${dec(buyback.spread.retailMdl, 2, lang)} lei tarif de la rețea − ${dec(buyback.spread.buybackMdl, 2, lang)} lei răscumpărare = ${dec(buyback.spread.spreadMdl, 2, lang)} lei (${dec(buyback.spread.sharePct, 0, lang)}% din tarif). Asta câștigă bateria pe fiecare kWh ciclat, nu tariful întreg, cum se scrie des în oferte.`,
            `is what a kWh is worth STORED rather than sold: ${dec(buyback.spread.retailMdl, 2, lang)} lei grid tariff − ${dec(buyback.spread.buybackMdl, 2, lang)} lei buy-back = ${dec(buyback.spread.spreadMdl, 2, lang)} lei (${dec(buyback.spread.sharePct, 0, lang)}% of the tariff). That is what the battery earns per cycled kWh, not the full tariff, as offers often claim.`,
            `— столько стоит кВт·ч, ОСТАВЛЕННЫЙ в батарее, а не проданный: ${dec(buyback.spread.retailMdl, 2, lang)} лей тариф − ${dec(buyback.spread.buybackMdl, 2, lang)} лей выкуп = ${dec(buyback.spread.spreadMdl, 2, lang)} лей (${dec(buyback.spread.sharePct, 0, lang)}% тарифа).`, `це вартість кВт·год, ЗАЛИШЕНОЇ в батареї, а не проданої: ${dec(buyback.spread.retailMdl, 2, lang)} лей тариф − ${dec(buyback.spread.buybackMdl, 2, lang)} лей викуп = ${dec(buyback.spread.spreadMdl, 2, lang)} лей (${dec(buyback.spread.sharePct, 0, lang)}% тарифу). Саме це заробляє батарея на кожній циклованій кВт·год, а не весь тариф, як часто стверджують пропозиції.`)}
        </span>
      </div>
      )}

      <div className="sp-yoy">
        {buyback.years.map((r) => (
          <div key={r.year}>
            <b>{dec(r.avg, 2, lang)} lei</b>
            <span>{r.year}{r.months < 12 ? `, ${r.months} ${t3(lang, "luni", "mo", "мес", "міс.")}` : ""}
              {r.yoyPct != null ? `, ${r.yoyPct > 0 ? "+" : ""}${dec(r.yoyPct, 0, lang)}%` : ""}</span>
          </div>
        ))}
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .sp-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
        .sp-cw,.sp-cn{display:block}
        .sp-cn{display:none}
        @media (max-width:640px){.sp-cw{display:none}.sp-cn{display:block}}
        .sp-src{font-size:11px;color:var(--muted);text-align:right;max-width:38ch;line-height:1.4}
        .sp-src b{font-weight:700;color:var(--ink)}
        .sp-lead{font-size:12.5px;color:var(--muted);margin:6px 0 14px;max-width:72ch;line-height:1.55}
        .sp-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:14px}
        .sp-m{background:var(--paper);border:1px solid var(--line);border-radius:0;padding:11px 13px}
        .sp-m b{display:block;font-family:var(--font-d,inherit);font-size:18px;font-weight:700;letter-spacing:-.01em;
          font-variant-numeric:tabular-nums;color:var(--ink)}
        .sp-m.good b{color:var(--green)}
        .sp-m span{display:block;margin-top:2px;font-size:10.5px;color:var(--muted);line-height:1.35}
        .sp-spread{margin-top:14px;padding:12px 14px;background:var(--amber-tint);border-radius:0;
          display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
        .sp-spread b{font-family:var(--font-d,inherit);font-size:20px;font-weight:700;color:var(--amber-ink);
          letter-spacing:-.01em;flex:none}
        .sp-spread span{flex:1;min-width:240px;font-size:12px;color:var(--ink);line-height:1.55}
        .sp-yoy{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-top:12px}
        .sp-yoy > div{padding:9px 12px;border-left:2px solid var(--line)}
        .sp-yoy b{display:block;font-family:var(--font-d,inherit);font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}
        .sp-yoy span{font-size:12.5px;color:var(--muted);letter-spacing:0}
      ` }} />
    </section>
  );
}
