// app/(app)/leads/LeadAttribution.jsx — the "which channel is paying off" panel.
// Server component: given every lead, it groups by marketing channel and shows
// total leads + how many became a quote, sorted so the best-performing channel leads.
//
// Kept light (2026-12-20, the user found the per-row bars bulky): one thin bar for the
// whole mix of channels, then a plain list with two numbers per channel.
import "./leadAttribution.css";
import { t } from "../../../lib/i18n.js";
import { CHANNEL_ORDER, CHANNEL_DOT, leadChannel } from "../../../lib/leadChannels.js";

export default function LeadAttribution({ leads, lang }) {
  if (!leads.length) return null;

  const by = {};
  for (const l of leads) {
    const ch = leadChannel(l);
    const b = by[ch] || (by[ch] = { total: 0, won: 0 });
    b.total++;
    if (l.status === "converted") b.won++;
  }

  // Only channels that actually have leads, best conversion first (then volume).
  const rows = CHANNEL_ORDER
    .filter(k => by[k])
    .map(k => ({ k, ...by[k] }))
    .sort((a, b) => (b.won - a.won) || (b.total - a.total));
  const total = rows.reduce((s, r) => s + r.total, 0);
  const totalWon = rows.reduce((s, r) => s + r.won, 0);

  return (
    <section id="channels" className="dx-card ld-attr" aria-labelledby="ld-attr-h">
      <h2 id="ld-attr-h" className="ld-attr-h">{t("lead_attribution", lang)}</h2>
      <p className="ld-attr-sum">{t(totalWon ? "lead_attr_sum" : "lead_attr_sum_none", lang, { n: total, q: totalWon })}</p>
      <span className="ld-attr-mix" aria-hidden="true">
        {rows.map((r) => <i key={r.k} style={{ flexGrow: r.total, background: CHANNEL_DOT[r.k] }} />)}
      </span>
      <table className="ld-attr-t">
        <thead>
          <tr><th scope="col"><span className="sr">{t("lead_channel", lang)}</span></th><th scope="col">{t("lead_attr_col_n", lang)}</th><th scope="col">{t("lead_attr_col_q", lang)}</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.k}>
              <th scope="row"><i style={{ background: CHANNEL_DOT[r.k] }} aria-hidden="true" />{t("lead_ch_" + r.k, lang)}</th>
              <td>{r.total}</td>
              <td className={r.won ? "on" : ""}>{r.won ? `${r.won} (${Math.round((r.won / r.total) * 100)}%)` : "0"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
