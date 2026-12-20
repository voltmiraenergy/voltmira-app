// app/my/_components/DiscoverView.jsx: a saved Discover result, drawn from the row exactly as it was saved: the figures, the three scenarios, the options
// compared, what the person entered, and what the result rests on (assumptions and sources, each as the engine recorded it). Nothing is recomputed
// or looked up again. Server component: everything here is text from the row, escaped by React.
import { fmtNum, fmtMoney, unitKwh } from "../../../lib/my/views.js";

const SCEN = [["pess", "p"], ["expc", "e"], ["opti", "o"]];

function Assumption({ a, results, t, lang }) {
  const p = a.params || {};
  const n = (v, d = 1) => fmtNum(v, lang, d);
  switch (a.code) {
    case "self_use":
      return <li>{t("as_self_use", { pct: n(p.pct, 0), lo: n(p.range && p.range[0], 0), hi: n(p.range && p.range[1], 0) })}</li>;
    case "scenario_bands":
      return (
        <li>
          {t("as_scenario_bands")}
          <ul className="bullets" style={{ marginTop: 8 }}>
            {SCEN.filter(([k]) => p[k]).map(([k]) => <li key={k}>{t("as_band_line", { name: t("scen_" + k), y: n(p[k].yield, 2), d: n(p[k].degradationPct, 1), g: n(p[k].tariffGrowthPct, 1) })}</li>)}
          </ul>
        </li>
      );
    case "system_cost":
      return p.eurPerKw != null ? <li>{t("as_system_cost", { eur: n(p.eurPerKw, 0) })}</li> : null;
    case "tariff":
      return <li>{t("as_tariff", { scheme: p.scheme || "", retail: n(p.retail, 2), export: n(p.export, 2), cur: p.currency || results.currency || "" })}</li>;
    case "consumption":
      return p.annualKwh != null ? <li>{t("as_consumption", { kwh: n(p.annualKwh, 0) })}</li> : null;
    case "model":
      return <li>{t("as_model", { name: p.name || "", calc: p.calc || "", date: (results.evidence && results.evidence.asOf) || "" })}</li>;
    default:
      return null;
  }
}

export default function DiscoverView({ row, t, lang }) {
  const r = row.results || {}, inp = row.inputs || {};
  const cur = r.currency || "";
  const money = (v) => fmtMoney(v, cur, lang);
  const pb = r.payback || {};
  const opts = Array.isArray(r.options) ? r.options : [];
  const sources = Array.isArray(row.sources) ? row.sources : [];
  const conf = row.confidence && row.confidence.level;
  return (
    <div className="stack-lg">
      <section className="card stack" aria-labelledby="dv-h">
        <h2 className="h2" id="dv-h">{t("dv_h")}</h2>
        <dl className="facts">
          <div><dt>{t("dv_rec")}</dt><dd>{fmtNum(r.recommendedKw, lang)} kWp</dd></div>
          <div><dt>{t("dv_prod")}</dt><dd>{fmtNum(r.prodKwh, lang, 0)} {unitKwh(lang)} <small>{t("per_year")}</small></dd></div>
          <div><dt>{t("dv_use")}</dt><dd>{fmtNum(r.annualConsKwh, lang, 0)} {unitKwh(lang)} <small>{t("per_year")}</small></dd></div>
          <div><dt>{t("dv_cost")}</dt><dd>{money(r.cost && r.cost.local)}{r.cost && r.cost.eur != null ? <small>{fmtMoney(r.cost.eur, "EUR", lang)}</small> : null}</dd></div>
          <div><dt>{t("dv_save")}</dt><dd>{money(r.annualSavings && r.annualSavings.local)}</dd></div>
          {r.baseline && r.baseline.annualLocal != null ? <div><dt>{t("dv_baseline")}</dt><dd>{money(r.baseline.annualLocal)}</dd></div> : null}
        </dl>
        <h3 className="h3" style={{ marginTop: 6 }}>{t("dv_payback")}</h3>
        <div className="pay">
          {SCEN.map(([k, cls]) => (
            <div className={cls} key={k}><small>{t("scen_" + k)}</small><b>{fmtNum(pb[k], lang)}</b><small>{t("years")}</small></div>
          ))}
        </div>
        {conf ? <p><span className="label">{t("conf_head")}</span><br />{t("conf_" + conf)}</p> : null}
        <p className="note">{t("dv_note")}</p>
      </section>

      {opts.length ? (
        <section aria-labelledby="dvo-h">
          <h2 className="h2" id="dvo-h" style={{ marginBottom: 14 }}>{t("dv_options")}</h2>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t("dv_col_size")}</th><th className="r">{t("dv_col_covers")}</th><th className="r">{t("dv_col_save")}</th><th className="r">{t("dv_col_pay")}</th></tr></thead>
              <tbody>
                {opts.map((o) => (
                  <tr key={o.kw} className={o.role === "recommended" ? "rec" : undefined}>
                    <th scope="row">{fmtNum(o.kw, lang)} kWp</th>
                    <td className="r">{fmtNum(o.coversPct, lang, 0)} %</td>
                    <td className="r">{money(o.year1 && o.year1.local)}</td>
                    <td className="r">{fmtNum(o.payback && o.payback.expc, lang)} {t("years")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="card stack" aria-labelledby="dvi-h">
        <h2 className="h3" id="dvi-h">{t("dv_inputs")}</h2>
        <dl className="facts">
          {inp.address ? <div><dt>{t("in_address")}</dt><dd>{String(inp.address)}</dd></div> : null}
          {inp.bill ? <div><dt>{t("in_bill")}</dt><dd>{money(Number(inp.bill))}</dd></div> : null}
          {inp.kwh ? <div><dt>{t("in_kwh")}</dt><dd>{fmtNum(Number(inp.kwh), lang, 0)}</dd></div> : null}
          {r.orientation ? <div><dt>{t("in_orientation")}</dt><dd>{fmtNum(r.orientation.angle, lang, 0)}°, {fmtNum(r.orientation.aspect, lang, 0)}°</dd></div> : null}
        </dl>
      </section>

      <section className="card stack" aria-labelledby="dvr-h">
        <h2 className="h3" id="dvr-h">{t("dv_rests")}</h2>
        <ul className="bullets">
          {(Array.isArray(row.assumptions) ? row.assumptions : []).map((a, i) => <Assumption key={i} a={a} results={r} t={t} lang={lang} />)}
        </ul>
        {sources.length ? (
          <>
            <h3 className="h3" style={{ marginTop: 6 }}>{t("dv_sources")}</h3>
            <ul className="bullets">
              {sources.map((s, i) => (
                <li key={i}>
                  {String(s.name || "").startsWith("tariff:")
                    ? t("src_tariff", { scheme: String(s.name).replace(/^tariff:\s*/, "") })
                    : t("src_sun", { name: s.name || "", dataset: s.dataset ? `, ${s.dataset}` : "", years: s.years ? `, ${s.years}` : "" })}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>
    </div>
  );
}
