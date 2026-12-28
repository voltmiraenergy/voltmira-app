// app/(app)/dashboard/StageBoard.jsx — every client once, in the column they have reached: contacts, offers, jobs, service
// (lib/dashboardFigures.js clientBoard). Each column says how many there are, what they are made of and how many have
// waited too long, then names the first few, those first, each with the days it has stood there. Server component: only
// links. On a phone a column is one row, since the lists themselves are one tap away in the bar at the bottom; `short` is
// the same rows beside the to-do list, for an account that has no contracts to chart there yet.
import Link from "next/link";
import { FileText, HardHat, Inbox, Wrench } from "lucide-react";
import Avatar from "../../../lib/Avatar.jsx";
import { dt } from "../../../lib/dashText.js";

const ICON = { leads: Inbox, offers: FileText, jobs: HardHat, service: Wrench };

/**
 * @param {{ columns: { id: "leads"|"offers"|"jobs"|"service", title: string, href: string, n: number, parts: string[], stuck: string,
 *   rows: { id: string, name: string, status: string, wait: string, stuck: boolean, href: string }[], more: string }[], lang: string, short?: boolean }} p
 */
export default function StageBoard({ columns, lang, short = false }) {
  return (
    <section className={"dx-card db-board" + (short ? " is-short" : "")} aria-labelledby="db-board-h">
      <header className="dx-card-head">
        <div><h2 id="db-board-h">{dt("bd_h", lang)}</h2>{!short && <p>{dt("bd_sub", lang)} <span className="db-days-why">{dt("bd_days", lang)}</span></p>}</div>
      </header>
      <div className="db-cols">
        {columns.map((c) => {
          const Icon = ICON[c.id];
          return (
            <section key={c.id} className="db-col" aria-labelledby={"db-col-" + c.id}>
              <Link href={c.href} className="db-col-h">
                <span className="db-col-ic" aria-hidden="true"><Icon size={18} strokeWidth={1.9} /></span>
                <h3 id={"db-col-" + c.id}>{c.title}</h3>
                <b>{c.n}</b>
                <span className="db-col-p">{c.n ? <>{c.parts.join(", ")}{c.stuck && <em>{c.stuck}</em>}</> : dt(`bd_${c.id}_0`, lang)}</span>
              </Link>
              {!short && c.rows.length > 0 && (
                <ul>
                  {c.rows.map((r) => (
                    <li key={r.id}>
                      <Link href={r.href}>
                        <Avatar name={r.name} size={30} />
                        <span>
                          <b>{r.name}</b>
                          {/* what has waited too long says so in its days; a running system, which counts none, in its words */}
                          <small><span className={r.stuck && !r.wait ? "is-late" : undefined}>{r.status}</span> {r.wait && <span className={r.stuck ? "is-late" : undefined}>{r.wait}</span>}</small>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {!short && c.more && <Link className="dx-link" href={c.href}>{c.more}</Link>}
            </section>
          );
        })}
      </div>
    </section>
  );
}
