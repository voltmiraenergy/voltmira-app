// app/(app)/dashboard/SignedChart.jsx — the contracts signed in the last six months, by value (lib/dashboardFigures.js
// signedMonths): this month in words and figures, then one bar a month on one scale from zero. A bar tells its month,
// value and count when it is pointed at, touched or reached with the keyboard, and says the same to a screen reader. A job
// whose signing day is not on record is counted under the chart, never placed in a month. Server component: the little
// window over a bar is CSS (dashboard.css), so it needs no script.
import Link from "next/link";
import { dt } from "../../../lib/dashText.js";

/**
 * @param {{ months: { month: string, short: string, long: string, n: number, eur: number, value: string, compact: string, count: string }[],
 *   undated: number, lang: string }} p  the last month is the current one
 */
export default function SignedChart({ months, undated, lang }) {
  const top = Math.max(...months.map((m) => m.eur));
  const best = months.findIndex((m) => m.eur === top);
  const now = months[months.length - 1];
  const name = now.long.replace(/\s*\d{4}.*$/, "");
  const month = name.charAt(0).toUpperCase() + name.slice(1);

  return (
    <section className="dx-card db-signed" aria-labelledby="db-signed-h">
      <header className="dx-card-head">
        <div><h2 id="db-signed-h">{dt("ch_h", lang)}</h2><p>{dt("ch_sub", lang)}</p></div>
        <Link className="dx-link" href="/activity?view=numbers">{dt("ch_all", lang)}</Link>
      </header>
      {now.n > 0
        ? <p className="db-now"><b>{now.value}</b><span>{dt("ch_now", lang, { month, n: now.n })}</span></p>
        : <p className="db-now"><span>{dt("ch_none", lang, { month })}</span></p>}
      <ol className="db-bars">
        {months.map((m, i) => (
          <li key={m.month} tabIndex={0} aria-label={`${m.long}: ${m.count}, ${m.value}`} className={i === months.length - 1 ? "is-now" : ""}>
            <span className="db-bar" style={{ "--h": top ? m.eur / top : 0 }}>
              {i === best && i !== months.length - 1 && <em>{m.compact}</em>}
              <span className="db-tip" aria-hidden="true"><b>{m.value}</b>{m.long}<br />{m.count}</span>
            </span>
            <small>{m.short}</small>
          </li>
        ))}
      </ol>
      {undated > 0 && <p className="db-small">{dt("ch_undated", lang, { n: undated })}</p>}
    </section>
  );
}
