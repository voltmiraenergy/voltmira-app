"use client";
// app/(app)/dashboard/WeekCard.jsx — the next seven days on one line: the visits to contacts, the crews' visits, the
// invoices falling due and the calls the installer promised (lib/dashboardFigures.js weekAhead). A strip of days with a
// mark for each thing, coloured by what it is, and under it the same things by day, each a link to its page. The crews'
// whole week, with who goes where, is on the Lucrări page.
import { useState } from "react";
import Link from "next/link";
import { dt } from "../../../lib/dashText.js";

const VISIBLE = 5;
const MARKS = 4;

/**
 * @param {{ days: { key: string, wd: string, d: string, label: string, title: string, items: { id: string, kind: "visit"|"crew"|"due"|"call"|"follow",
 *   time: string, name: string, what: string, href: string }[] }[], book: string, labels: { all: string, less: string }, lang: string }} p
 */
export default function WeekCard({ days, book, labels, lang }) {
  const [all, setAll] = useState(false);
  const n = days.reduce((sum, d) => sum + d.items.length, 0);
  // whole days until about five things are shown, so a day is never cut in two
  const shown = [];
  let count = 0;
  for (const d of days) {
    if (!d.items.length) continue;
    if (!all && count && count + d.items.length > VISIBLE) break;
    shown.push(d); count += d.items.length;
  }

  return (
    <section className="dx-card db-week" aria-labelledby="db-week-h">
      <header className="dx-card-head">
        <h2 id="db-week-h">{dt("wk_h", lang)}</h2>
        <Link className="dx-link" href="/jobs?view=week">{dt("wk_link", lang)}</Link>
      </header>
      <ol className="db-days">
        {days.map((d, i) => (
          <li key={d.key} className={(i === 0 ? "is-today" : "") + (d.items.length ? "" : " is-free")}>
            <span className="sr">{d.label}</span>
            <span aria-hidden="true">{d.wd}</span>
            <b aria-hidden="true">{d.d}</b>
            <i aria-hidden="true">{d.items.slice(0, MARKS).map((x) => <u key={x.id} className={"w-" + x.kind} />)}</i>
          </li>
        ))}
      </ol>
      {n ? (
        <>
          <div className="db-ag">
            {shown.map((d) => (
              <div key={d.key}>
                <h3>{d.title}</h3>
                <ul>
                  {d.items.map((x) => (
                    <li key={x.id}>
                      <Link href={x.href} className={"w-" + x.kind}>
                        <time>{x.time}</time>
                        <span><b>{x.name}</b><small>{x.what}</small></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {(all || count < n) && n > VISIBLE && (
            <p className="db-foot"><button type="button" className="dx-link" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? labels.less : labels.all.replace("{n}", String(n))}</button></p>
          )}
        </>
      ) : (
        <div className="db-none"><p>{dt("wk_none", lang)}</p><Link className="dx-btn" href={book}>{dt("wk_book_lead", lang)}</Link></div>
      )}
    </section>
  );
}
