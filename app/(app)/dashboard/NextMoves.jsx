"use client";
// app/(app)/dashboard/NextMoves.jsx — "To do": what needs the installer now, most urgent first (lib/dashboardMoves.js ranks
// it on the server and says why each row is there). Five rows at a time, each with the buttons that move it on
// (actions.jsx). Three filters on top: all, today (dated today or due by today) and urgent (the top of the ranking). The
// round tick, "done for today", is the installer's own note, kept in this browser (dayTicks.js): it changes nothing in the
// offer and is gone by itself the next morning.
import { useRef, useState } from "react";
import Link from "next/link";
import { Activity, Calendar, Check, Clock, Eye, FileImage, Flame, Mail, MapPin, MessageSquareText, Package, Pencil, Phone, Play, Plug, ReceiptText,
  TrendingDown, TriangleAlert, UserPlus, Wrench } from "lucide-react";
import { dt } from "../../../lib/dashText.js";
import { useTicks } from "./dayTicks.js";
import ActionRow, { Said, SaidAloud, useActions } from "./actions.jsx";
import { whole } from "./whole.jsx";

const VISIBLE = 5;
const FILTERS = ["all", "today", "urgent"];
const ICON = {
  live: Eye, hot: Flame, followup: Calendar, unopened: Mail, quiet: Clock, lead: UserPlus, callback: Phone, request: MessageSquareText, visit: MapPin,
  visit_done: Pencil, draft: Pencil, won_start: Play, install: Wrench, invoice: ReceiptText, pay_late: ReceiptText, pay_proof: FileImage, grid: Plug,
  gap: TriangleAlert, health: TrendingDown, nodata: Activity, unmonitored: Activity, stock: Package, short: Package, meta: Plug,
};

/** "**bold** plain" as React nodes. Only the dictionaries write these marks. */
function rich(s) {
  return String(s).split("**").map((part, i) => (i % 2 ? <b key={i}>{whole(part)}</b> : <span key={i}>{whole(part)}</span>));
}

/**
 * @param {{ moves: object[], stuck: number, kinds: Record<string, string>, labels: object, todayKey: string, lang: string }} p
 *   `stuck`: how many offers and jobs have stood too long where they are, the number /projects?view=stuck lists
 */
export default function NextMoves({ moves, stuck, kinds, labels, todayKey, lang }) {
  const [all, setAll] = useState(false);
  const [view, setView] = useState("all");
  const { done, tick, restore } = useTicks(todayKey);
  const acts = useActions({ lang, todayKey });
  const head = useRef(null);
  // the row that was put away takes the focus with it: back to the title
  const put = (m) => { tick(m.key); head.current?.focus({ preventScroll: true }); };

  const open = moves.filter((m) => !done[m.key]);
  const of = (k) => (k === "all" ? open : open.filter((m) => m[k]));
  const active = of(view);
  const away = moves.length - open.length;
  const shown = all ? active : active.slice(0, VISIBLE);
  // the message of a row that has left the list is said on top of it
  const loose = acts.said && !shown.some((m) => m.key === acts.said.key);

  return (
    <section className="dx-card dx-moves" aria-labelledby="dx-moves-h">
      <header className="dx-card-head">
        <div>
          <h2 id="dx-moves-h" ref={head} tabIndex={-1}>{labels.title}{open.length > 0 && <span className="dx-count">{open.length}</span>}</h2>
          <p>{dt("td_sub", lang)}</p>
        </div>
        {stuck > 0 && <Link className="dx-link dx-stuck-link" href="/projects?view=stuck">{dt("stuck_q", lang, { n: stuck })}</Link>}
      </header>
      <SaidAloud said={acts.said} labels={labels.acts} lang={lang} />
      {open.length > 0 && (
        <div className="dx-mfilter" role="group" aria-label={labels.title}>
          {FILTERS.map((k) => (
            <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => { setView(k); setAll(false); }}>
              {dt("td_" + k, lang)}<span>{of(k).length}</span>
            </button>
          ))}
        </div>
      )}
      {loose && <div className="dx-said"><Said said={acts.said} labels={labels.acts} lang={lang} /></div>}

      {shown.length > 0 ? (
        <ol className="dx-move-list">
          {shown.map((m) => {
            const Icon = ICON[m.kind] || Activity;
            return (
              <li key={m.key} className={"dx-move k-" + m.kind}>
                <span className="dx-move-ic" aria-hidden="true"><Icon size={17} strokeWidth={2} /></span>
                <div className="dx-move-body">
                  <div className="dx-move-who">
                    <Link href={m.href} className="dx-move-title">{m.title}</Link>
                    {m.sub && <span className="dx-move-sub">{m.sub}</span>}
                    {m.hot && <span className="dx-hot">{labels.hot}</span>}
                    {m.ago && <time>{m.ago}</time>}
                  </div>
                  <p className="dx-move-reason"><b className="dx-kind">{kinds[m.kind]}</b>{rich(m.reason)}</p>
                  {m.note && <p className="dx-move-note">{m.note}</p>}
                  <ActionRow m={m} acts={acts} labels={labels.acts} lang={lang} />
                </div>
                <button type="button" className="dx-done" title={labels.done} aria-label={`${labels.done}: ${m.title}`} onClick={() => put(m)}>
                  <Check size={15} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      ) : open.length > 0 ? (
        <p className="dx-muted-note">{dt("td_none", lang)}</p>
      ) : (
        <div className="dx-empty">
          <span className="dx-empty-ic" aria-hidden="true"><Check size={20} strokeWidth={2.4} /></span>
          <b>{labels.emptyT}</b>
          <span>{labels.emptyS}</span>
        </div>
      )}

      {(active.length > VISIBLE || away > 0) && (
        <footer className="dx-moves-foot">
          {active.length > VISIBLE
            ? <button type="button" className="dx-link" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? labels.less : labels.more.replace("{n}", String(active.length))}</button>
            : <span />}
          {away > 0 && (
            <span className="dx-hidden">{dt("away", lang, { n: away })}<button type="button" className="dx-link" onClick={restore}>{dt("back", lang)}</button></span>
          )}
        </footer>
      )}
      {acts.dialog}
    </section>
  );
}
