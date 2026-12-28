"use client";
// app/(app)/dashboard/TodoCard.jsx — "To do": what needs the installer now, most urgent first (lib/dashboardMoves.js
// ranks it on the server and says why each row is there). The first one stands on its own at the top with all its buttons;
// each row under it has one button, the one that moves it on, and the rest in its menu (2026-12-26: every row had four
// buttons, an age and a tick, and twenty looked alike). "Done for today" puts a row away until tomorrow (dayTicks.js).
import { useRef, useState } from "react";
import Link from "next/link";
import { Package, Plug, X } from "lucide-react";
import Avatar from "../../../lib/Avatar.jsx";
import MoreMenu from "../../../components/MoreMenu.jsx";
import { dt } from "../../../lib/dashText.js";
import { useTicks } from "./dayTicks.js";
import { ActionButton, menuItems, useActions } from "./actions.jsx";
import { whole } from "./whole.jsx";

const VISIBLE = 6;
const BRIEF = 2; // so few that the card takes the whole width (dashboard.css .is-brief)
const TILE = { stock: Package, meta: Plug };

/** "**bold** plain" as React nodes. Only the dictionaries write these marks. */
function rich(s) {
  return String(s).split("**").map((part, i) => (i % 2 ? <b key={i}>{whole(part)}</b> : <span key={i}>{whole(part)}</span>));
}

function Tile({ m, size }) {
  const Icon = TILE[m.kind];
  return Icon
    ? <span className="db-tile" style={{ width: size, height: size }} aria-hidden="true"><Icon size={Math.round(size * 0.46)} strokeWidth={2} /></span>
    : <Avatar name={m.name || m.title} size={size} />;
}

/** Who, and why it is here: the same words for the first one and for the rows. */
function About({ m, labels }) {
  return (
    <div className="db-tx">
      <p className="db-who">
        <Link href={m.href} className="db-name">{m.title}</Link>
        {m.hot && <span className="dx-hot">{labels.hot}</span>}
        {m.sub && <span>{m.sub}</span>}
      </p>
      <p className="db-why"><b className="db-kind">{labels.kinds[m.kind]}</b>{rich(m.reason)}</p>
      {m.note && <p className="db-note">{m.note}</p>}
    </div>
  );
}

export default function TodoCard({ moves, labels, todayKey, lang }) {
  const [all, setAll] = useState(false);
  const { done, tick, restore } = useTicks(todayKey);
  const acts = useActions({ lang, todayKey });
  const head = useRef(null);
  // the row that was put away takes the focus with it: back to the title
  const put = (m) => { tick(m.key); head.current?.focus({ preventScroll: true }); };

  const open = moves.filter((m) => !done[m.key]);
  const away = moves.length - open.length;
  const [first, ...rest] = open;
  const rows = all ? rest : rest.slice(0, VISIBLE - 1);

  return (
    <section className={"dx-card db-todo" + (open.length <= BRIEF ? " is-brief" : "") + (open.length === 1 ? " is-one" : "")} aria-labelledby="db-todo-h">
      <header className="dx-card-head">
        <h2 id="db-todo-h" ref={head} tabIndex={-1}>{labels.title}{open.length > 0 && <span className="dx-count">{open.length}</span>}</h2>
        {away > 0 && (
          <p className="db-away">{dt("away", lang, { n: away })}
            <button type="button" className="dx-link" onClick={restore}>{dt("back", lang)}</button></p>
        )}
      </header>

      <div role="status">
        {acts.said && (
          <div className={"db-said" + (acts.said.ok ? "" : " bad")}>
            <p>{acts.said.ok ? dt("copied", lang, { name: acts.said.name }) : labels.failed}{acts.said.url && <span>{acts.said.url}</span>}</p>
            <button type="button" className="dx-btn icon" aria-label={dt("said_x", lang)} title={dt("said_x", lang)} onClick={acts.hush}><X size={15} aria-hidden="true" /></button>
          </div>
        )}
      </div>

      {first ? (
        <>
          <article className={"db-first k-" + first.kind} aria-label={first.title}>
            <div className="db-first-h">
              <p>{dt("first_h", lang)}</p>
              <button type="button" className="db-put" aria-label={`${labels.done}: ${first.title}`} onClick={() => put(first)}>{labels.done}</button>
            </div>
            <div className="db-first-in">
              <Tile m={first} size={46} />
              <About m={first} labels={labels} />
            </div>
            <div className="db-first-acts">
              {first.actions.map((a, i) => <ActionButton key={a.type + a.label} a={a} m={first} acts={acts} labels={labels} primary={i === 0} />)}
            </div>
          </article>

          {rows.length > 0 && (
            <ol className="db-rows">
              {rows.map((m) => (
                <li key={m.key} className={"db-row k-" + m.kind}>
                  <Tile m={m} size={38} />
                  <About m={m} labels={labels} />
                  <div className="db-row-acts">
                    {m.actions[0] && <ActionButton a={m.actions[0]} m={m} acts={acts} labels={labels} />}
                    <MoreMenu label={dt("more_for", lang, { name: m.title })}
                      items={[...menuItems(m.actions.slice(1), m, acts, labels), { label: labels.done, onClick: () => put(m) }]} />
                  </div>
                </li>
              ))}
            </ol>
          )}

          {open.length > VISIBLE && (
            <p className="db-foot"><button type="button" className="dx-link" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? labels.less : labels.more.replace("{n}", String(open.length))}</button></p>
          )}
        </>
      ) : (
        <div className="db-clear"><b>{labels.emptyT}</b><p>{labels.emptyS}</p></div>
      )}
      {acts.dialog}
    </section>
  );
}
