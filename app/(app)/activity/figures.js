// app/(app)/activity/figures.js — the whole book in seven numbers, and the last 30 days against the 30 before. The
// "Figures" tab of Activity (NumbersView.jsx) and the same tab on the dashboard both read them here, so the two can never
// disagree. Server only, no reads of its own: every number is computed from the rows it is handed; nothing is illustrative.
import { t } from "../../../lib/i18n.js";
import { leadToQuote } from "../../../lib/leadToQuote.js";
import { qft } from "../../../lib/quoteFastText.js";
import { dec } from "../../../lib/decimals.js";
import { fillWords } from "../../../lib/plural.js";
import { flowStages } from "../../../lib/dashboardMoves.js";
import { periodCompare } from "../../../lib/workflow.js";
import { emptyText } from "../../../lib/emptyValue.js";
import { paybackText } from "../../../lib/paybackText.js";

/**
 * @param {{ list: object[], stats: Map<string, object>, leads: object[], Q: Map<string, object>, gross: Map<string, number>, E: object,
 *   fmt: (eur: number) => string, lang: string, now: number }} p  `leads`: the contacts that became offers; `Q`: the engine's
 *   result per offer; `gross`: the full system price per offer
 * @returns {{ vitals: { label: string, sub: string, value: string }[], period: object }}  what Numbers.jsx shows
 */
export function bookFigures({ list, stats, leads, Q, gross, E, fmt, lang, now }) {
  const none = emptyText(lang);
  let out = 0, sentN = 0, won = 0, lost = 0, pbSum = 0, pbN = 0, wonValue = 0, closeSum = 0, closeN = 0;
  for (const r of list) {
    const q = Q.get(r.id);
    if (r.status === "sent") { out += gross.get(r.id) || 0; sentN++; }
    if (r.status === "lost") lost++;
    // Only quotes that went out; a quote that never pays back counts at the horizon.
    if (r.status === "sent" || r.status === "won") { pbSum += (q.payback === null ? q.horizon : q.payback); pbN++; }
    if (r.status !== "won") continue;
    won++; wonValue += gross.get(r.id) || 0;
    const st = stats.get(r.id);
    // The acceptance date, not updated_at, which drifts whenever a won quote is edited.
    const days = st?.sentAt ? (new Date(st.acceptedAt || r.updated_at) - new Date(st.sentAt)) / 864e5 : -1;
    if (days >= 0) { closeSum += days; closeN++; }
  }
  const avgPb = pbN ? pbSum / pbN : null;
  const { openRate } = flowStages({ projects: list, stats, leads, gross });
  // lead to quote: the median wait from a contact arriving to its offer link, last 90 days
  const l2q = leadToQuote(leads, [...stats].map(([project_id, s]) => ({ project_id, created_at: s.sentAt })));

  const vitals = [
    { label: t("dx_k_out", lang), sub: t("dx_v_out", lang, { n: sentN }), value: fmt(out) },
    { label: t("dx_k_open", lang), sub: t("dx_k_open_s", lang), value: openRate != null ? openRate + "%" : none },
    { label: t("kpi_winrate", lang), sub: t("dx_v_record", lang, { w: won, l: lost }), value: won + lost ? Math.round((won / (won + lost)) * 100) + "%" : none },
    { label: t("kpi_avgclose", lang), sub: t("dx_v_close", lang), value: closeN ? Math.round(closeSum / closeN) + " " + t("days", lang) : none },
    { label: t("kpi_payback", lang), sub: t("dx_v_pb", lang), value: avgPb === null ? none : paybackText(avgPb, E.horizon, lang) },
    { label: t("kpi_avgdeal", lang), sub: t("dx_v_deals", lang), value: won ? fmt(wonValue / won) : none },
    { label: qft("l2q_h", lang), sub: l2q.count ? fillWords(qft("l2q_sub", lang), { n: l2q.count }, lang) : qft("l2q_none", lang),
      value: l2q.medianHours == null ? none
        : l2q.medianHours < 48 ? qft("hours", lang, { n: dec(l2q.medianHours, l2q.medianHours < 10 ? 1 : 0, lang) })
        : qft("days", lang, { n: dec(l2q.medianHours / 24, 1, lang) }) },
  ];
  return { vitals, period: periodCompare({ projects: list, stats, leads, value: gross, now }) };
}
