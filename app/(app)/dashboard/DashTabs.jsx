"use client";
// app/(app)/dashboard/DashTabs.jsx — the book in one card: recent quotes, new leads, jobs being installed, paperwork, the
// figures and the activity, one tab at a time instead of six stacked sections. The panels are made on the server
// (page.jsx) and handed in as `tabs[].content`; this only switches between them, and remembers the last one opened in this
// browser. The arrow keys move along the tabs.
import { Fragment, useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";

const KEY = "voltmira_dash_tab";
const hear = new Set();
let kept = "";                                    // this visit's tab, when the browser keeps no storage
const saved = () => { try { return localStorage.getItem(KEY) || kept; } catch { return kept; } };
const listen = (fn) => { hear.add(fn); return () => hear.delete(fn); };
function save(id) {
  kept = id;
  try { localStorage.setItem(KEY, id); } catch { /* not remembered, still switches */ }
  for (const fn of hear) fn();
}

/** @param {{ tabs: { id: string, label: string, count?: number, href?: string, link?: string, note?: string, content: import("react").ReactNode }[], label: string }} p */
export default function DashTabs({ tabs, label }) {
  const id = useSyncExternalStore(listen, saved, () => "");
  const row = useRef(null);
  const cur = tabs.find((x) => x.id === id) || tabs[0];

  // on a phone the row is wider than the screen: the open tab is brought into it (the row moves, never the page)
  useEffect(() => {
    const r = row.current, on = r?.querySelector('[aria-selected="true"]');
    if (!on || r.scrollWidth <= r.clientWidth) return;
    r.scrollLeft += on.getBoundingClientRect().left - r.getBoundingClientRect().left - (r.clientWidth - on.offsetWidth) / 2;
  }, [cur.id]);

  function onKey(e) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const to = step ? (tabs.indexOf(cur) + step + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    save(tabs[to].id);
    row.current?.children[to]?.focus();
  }

  return (
    <section className="dx-card dx-book" aria-label={label}>
      <header className="dx-book-head">
        <div className="dx-tabs" role="tablist" aria-label={label} ref={row} onKeyDown={onKey}>
          {tabs.map((x) => (
            <button key={x.id} type="button" role="tab" id={"dx-book-" + x.id} aria-selected={x === cur} aria-controls="dx-book-panel" tabIndex={x === cur ? 0 : -1}
              className={x === cur ? "on" : ""} onClick={() => save(x.id)}>
              {x.label}{x.count != null && <span>{x.count}</span>}
            </button>
          ))}
        </div>
        {cur.href && <Link className="dx-link" href={cur.href}>{cur.link}</Link>}
      </header>
      <div id="dx-book-panel" role="tabpanel" aria-labelledby={"dx-book-" + cur.id}>
        {cur.note && <p className="dx-book-note">{cur.note}</p>}
        {/* its own keyed place: React 19 otherwise reads a server-made panel beside the note as a list child without a key */}
        <Fragment key={cur.id}>{cur.content}</Fragment>
      </div>
    </section>
  );
}
