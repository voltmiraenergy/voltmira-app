// app/my/_components/AnalysisBits.jsx: the small, shared ways a saved analysis is summarised on the dashboard and in the lists. Server components:
// they only draw what the saved row says (its summary), never recompute anything.
import { fmtNum, fmtMoney, groupStates, stateLabel } from "../../../lib/my/views.js";

/** A verdict in words with its one leaning stroke (never a dot, never a tick). */
export function StateChip({ state, vt }) {
  return <span className={`st v-${state}`}><i className="vm" />{stateLabel(state, vt)}</span>;
}

/** The five questions of a Verify result, each with its state. The question's short name here; the full question is on the saved result itself. */
export function VerifyStates({ summary, vt, t }) {
  return (
    <ul className="states">
      {groupStates(summary && summary.groups).map(({ id, state }) => (
        <li key={id}><span className="label">{t("grp_" + id)}</span><StateChip state={state} vt={vt} /></li>
      ))}
    </ul>
  );
}

/** The headline figures of a Discover result, from its saved summary. */
export function DiscoverFacts({ summary, t, lang }) {
  const s = summary || {};
  const cur = s.currency || "";
  return (
    <dl className="facts">
      {s.recommendedKw != null ? <div><dt>{t("dv_rec")}</dt><dd>{fmtNum(s.recommendedKw, lang)} kWp</dd></div> : null}
      {s.annualSavingsLocal != null ? <div><dt>{t("dv_save")}</dt><dd>{fmtMoney(s.annualSavingsLocal, cur, lang)}</dd></div> : null}
      {s.payback && s.payback.expc != null ? <div><dt>{t("dv_payback")}</dt><dd>{fmtNum(s.payback.opti, lang)} {t("to")} {fmtNum(s.payback.pess, lang)} {t("years")}<small>{t("scen_expc")}: {fmtNum(s.payback.expc, lang)} {t("years")}</small></dd></div> : null}
      {s.confidence ? <div><dt>{t("conf_head")}</dt><dd>{t("conf_" + s.confidence)}</dd></div> : null}
    </dl>
  );
}
