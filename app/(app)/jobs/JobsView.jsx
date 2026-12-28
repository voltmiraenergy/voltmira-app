"use client";
// app/(app)/jobs/JobsView.jsx — the jobs board and the crews' week. A card stands at the step being worked on
// (lib/jobBoard.js, the same steps as the job's own page): dragged on a computer, or moved with "Move to" anywhere, and
// the steps before it are recorded. The week shows each crew's visits by day; a visit is planned or moved in a
// dialog that warns of a double booking and emails the client unless its switch is off (lib/jobActions.js).
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, KanbanSquare, Wallet, Plus, ChevronLeft, ChevronRight, Users, Mail, PenLine, Hourglass } from "lucide-react";
import { BOARD_COLUMNS, boardOf, moveTo } from "../../../lib/jobBoard.js";
import { visitsByDay, mondayOf } from "../../../lib/crewVisits.js";
import { jt } from "../../../lib/jobText.js";
import { fmtDate, fmtTime } from "../../../lib/tz.js";
import { saveCrew } from "../../../lib/jobActions.js";
import { requestChange } from "../../../lib/changeClient.js";
import { pt } from "../../../lib/payText.js";
import CashView from "./CashView.jsx";
import VisitDialog, { visitForm } from "./VisitDialog.jsx";

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };
const DAY = 864e5;
const shift = (key, days) => new Date(Date.parse(key + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => (a && b ? Math.max(0, Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(String(a).slice(0, 10) + "T00:00:00Z")) / DAY)) : null);

export default function JobsView({ data, cash = null, tab: tab0 }) {
  const router = useRouter();
  const lang = data?.lang || "ro";
  const J = (k, v) => jt(k, lang, v);
  const loc = LOCS[lang] || "ro-RO";
  const [tab, setTab] = useState(tab0);
  const [projects, setProjects] = useState(data?.projects || []);
  const [msg, setMsg] = useState("");
  const [drag, setDrag] = useState(null);
  const [visit, setVisit] = useState(null);     // the visit in the dialog
  const [crewEdit, setCrewEdit] = useState(null);

  // on a phone the week is wider than the screen: it opens on today, not on a Monday that is often empty
  const weekRef = useRef(null);
  useEffect(() => {
    const w = weekRef.current, on = w?.querySelector("thead .is-today");
    if (on && w.scrollWidth > w.clientWidth) w.scrollLeft = on.offsetLeft - w.querySelector("thead th").offsetWidth;
  }, [tab, data?.monday]);

  const board = useMemo(() => boardOf(projects, data?.upcoming || [], data?.today || null), [projects, data]);
  const day = (iso) => fmtDate(iso, loc, { weekday: "short", day: "numeric", month: "short" });

  if (data?.error) return <div className="dx"><p className="dx-muted-note">{data.error}</p></div>;

  async function move(id, column) {
    const before = projects;
    setProjects((ps) => ps.map((p) => (p.id === id ? { ...p, install_progress: moveTo(p.install_progress, column, data.today, p.market) } : p)));
    setMsg("");
    // it asks first when a step passed on the way issues an invoice; a "no" puts the card back
    const r = await requestChange({ kind: "column", ids: [id], column }).catch(() => ({ ok: false, lost: true }));
    if (!r.ok) { setProjects(before); if (r.lost) setMsg(J("e_move")); return; }
    if (r.progress) setProjects((ps) => ps.map((p) => (p.id === id ? { ...p, install_progress: r.progress } : p)));
    router.refresh();
  }
  const goWeek = (monday) => { router.push(`/jobs?view=week&week=${monday}`); };
  const pick = (t) => { setTab(t); window.history.replaceState(null, "", t === "week" ? `/jobs?view=week&week=${data.monday}` : t === "cash" ? "/jobs?view=cash" : "/jobs"); };

  const byDay = visitsByDay(data?.weekVisits || [], data?.monday);
  const crewRows = [...(data?.crews || []).filter((c) => c.active), ...((data?.weekVisits || []).some((v) => !v.crew_id) ? [{ id: null, name: J("no_crew"), color: "#8E998F" }] : [])];
  const jobName = new Map((data?.visitJobs || []).map((j) => [j.id, j.label]));

  return (
    <div className="dx jbx">
      <header className="dx-head">
        <div className="dx-hello">
          <h1>{J("title")}</h1>
          <p className="dx-summary">{J("sub")}</p>
        </div>
        <div className="dx-head-tools">
          <nav className="dx-tabs" aria-label={J("title")}>
            <button type="button" className={tab === "board" ? "on" : ""} aria-pressed={tab === "board"} onClick={() => pick("board")}><KanbanSquare size={14} aria-hidden="true" />{J("tab_board")}</button>
            <button type="button" className={tab === "week" ? "on" : ""} aria-pressed={tab === "week"} onClick={() => pick("week")}><CalendarDays size={14} aria-hidden="true" />{J("tab_week")}</button>
            <button type="button" className={tab === "cash" ? "on" : ""} aria-pressed={tab === "cash"} onClick={() => pick("cash")}><Wallet size={14} aria-hidden="true" />{pt("tab_cash", lang)}</button>
          </nav>
          {!data?.needsDb && tab !== "cash" && <button type="button" className="btn amber" onClick={() => setVisit(visitForm(null, data))}><Plus size={15} aria-hidden="true" />{J("add_visit")}</button>}
        </div>
      </header>

      {data?.needsDb && <p className="jb-warn" role="status">{J("needs_db")}</p>}
      {msg && <p className="jb-warn" role="alert">{msg}</p>}

      {tab === "cash" ? <CashView cash={cash} lang={lang} /> : tab === "board" ? (
        projects.length === 0 ? <p className="dx-muted-note">{J("board_empty")}</p> : (
          <>
            <p className="jb-hint">{J("move_hint")}</p>
            <div className="jb-board" role="list">
              {BOARD_COLUMNS.map((col) => (
                <section key={col} className={"jb-col" + (board[col].length ? "" : " is-empty") + (drag && drag.from !== col ? " is-target" : "")} role="listitem" aria-labelledby={`jb-h-${col}`}
                  onDragOver={(e) => { if (drag) e.preventDefault(); }}
                  onDrop={(e) => { e.preventDefault(); if (drag && drag.from !== col) move(drag.id, col); setDrag(null); }}>
                  <h2 id={`jb-h-${col}`}>{J("col_" + col)}<span className="dx-count">{board[col].length}</span></h2>
                  {board[col].length === 0 && <p className="jb-none">{J("col_empty")}</p>}
                  {board[col].map((c) => {
                    const site = data.sites?.[c.id];
                    const waited = daysBetween(c.since, data.today);
                    return (
                      <article key={c.id} className={"jb-card" + (c.stuck ? " is-stuck" : "")} draggable onDragStart={() => setDrag({ id: c.id, from: col })} onDragEnd={() => setDrag(null)}>
                        <Link href={`/projects/${c.id}`} className="jb-name">{c.client_name || c.title}</Link>
                        <small>{c.title && c.client_name ? c.title + ", " : ""}{Number(c.kw).toLocaleString(loc, { maximumFractionDigits: 1 })} kW</small>
                        {c.stuck ? (
                          // waited past the working rule for the next step (lib/jobBoard.js stuckOf): said, with where to act
                          <p className="jb-stuck" role="status">
                            <Hourglass size={13} aria-hidden="true" />
                            <span>{c.stuck.grid ? J("stuck_op", { n: c.stuck.days }) : J("stuck_at", { n: c.stuck.days, col: J("col_" + c.stuck.column) })}</span>
                            <Link href={c.stuck.grid ? "/grid" : `/projects/${c.id}#workflow`}>{J("stuck_next")}</Link>
                          </p>
                        ) : waited != null && <small>{J("days_here", { n: waited })}</small>}
                        {c.nextVisit && <small className="jb-next"><CalendarDays size={12} aria-hidden="true" />{J("next_visit", { d: `${day(c.nextVisit.starts_at)}, ${fmtTime(c.nextVisit.starts_at, loc)}` })}</small>}
                        {site && (site.done > 0 || site.signed) && <small className="jb-site">{site.signed ? <><PenLine size={12} aria-hidden="true" />{J("signed_by_client")}</> : J("record_n", { d: site.done, t: site.total })}</small>}
                        <label className="jb-move">
                          <span className="sr">{J("move_to")}</span>
                          <select value={col} onChange={(e) => move(c.id, e.target.value)} aria-label={`${J("move_to")}: ${c.client_name || c.title}`}>
                            {BOARD_COLUMNS.map((x) => <option key={x} value={x}>{J("col_" + x)}</option>)}
                          </select>
                        </label>
                      </article>
                    );
                  })}
                  {col === "done" && board.older > 0 && <p className="jb-none"><Link href="/service">{J("older", { n: board.older })}</Link></p>}
                </section>
              ))}
            </div>
          </>
        )
      ) : (
        <section className="dx-card jb-week" aria-labelledby="jb-week-h">
          <header className="jb-week-head">
            <h2 id="jb-week-h">{J("week_of", { d: fmtDate(data.monday + "T12:00:00Z", loc, { day: "numeric", month: "long" }) })}</h2>
            <div className="jb-week-nav">
              <button type="button" className="dx-btn icon" aria-label={J("prev_week")} onClick={() => goWeek(shift(data.monday, -7))}><ChevronLeft size={16} /></button>
              <button type="button" className="dx-btn" onClick={() => goWeek(mondayOf(data.today))}>{J("this_week")}</button>
              <button type="button" className="dx-btn icon" aria-label={J("next_week")} onClick={() => goWeek(shift(data.monday, 7))}><ChevronRight size={16} /></button>
            </div>
          </header>
          {crewRows.length === 0 ? <p className="dx-muted-note">{J("crews_empty")}</p> : (
            <div className="jb-grid-wrap" ref={weekRef}>
              <table className="jb-grid">
                <thead>
                  <tr><th scope="col">{J("crews_h")}</th>{data.days.map((d) => <th key={d} scope="col" className={d === data.today ? "is-today" : ""}>{fmtDate(d + "T12:00:00Z", loc, { weekday: "short", day: "numeric" })}</th>)}</tr>
                </thead>
                <tbody>
                  {crewRows.map((c) => (
                    <tr key={c.id || "none"}>
                      <th scope="row"><span className="jb-dot" style={{ background: c.color }} aria-hidden="true" />{c.name}{c.members && <small>{c.members}</small>}</th>
                      {data.days.map((d) => (
                        <td key={d} className={d === data.today ? "is-today" : ""}>
                          {byDay[d].filter((v) => (v.crew_id || null) === c.id).map((v) => (
                            <button key={v.id} type="button" className={"jb-visit k-" + v.kind} style={{ borderColor: c.color }} onClick={() => setVisit(visitForm(v))}>
                              <b>{fmtTime(v.starts_at, loc)} {fmtTime(v.ends_at, loc)}</b>
                              <span>{jobName.get(v.project_id) || ""}</span>
                              <small>{J("k_" + v.kind)}{v.notified_at ? <> <Mail size={11} aria-label={J("v_told", { d: day(v.notified_at) })} /></> : null}</small>
                            </button>
                          ))}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="jb-crews">
            <h3><Users size={15} aria-hidden="true" />{J("crews_h")}</h3>
            <ul>
              {(data?.crews || []).map((c) => (
                <li key={c.id} className={c.active ? "" : "is-off"}>
                  <span className="jb-dot" style={{ background: c.color }} aria-hidden="true" />
                  <b>{c.name}</b><span>{c.members}</span>
                  <button type="button" className="dx-btn" onClick={() => setCrewEdit({ ...c })}>{J("edit")}</button>
                </li>
              ))}
            </ul>
            {!data?.needsDb && <button type="button" className="btn ghost sm" onClick={() => setCrewEdit({ name: "", members: "", color: "#1e6b4e", active: true })}><Plus size={14} aria-hidden="true" />{J("crew_add")}</button>}
          </div>
        </section>
      )}

      {visit && <VisitDialog lang={lang} form={visit} crews={data?.crews || []} jobs={data?.visitJobs || []} onClose={() => setVisit(null)} onSaved={() => { setVisit(null); router.refresh(); }} />}
      {crewEdit && <CrewDialog lang={lang} crew={crewEdit} onClose={() => setCrewEdit(null)} onSaved={() => { setCrewEdit(null); router.refresh(); }} />}
    </div>
  );
}

function CrewDialog({ lang, crew, onClose, onSaved }) {
  const J = (k, v) => jt(k, lang, v);
  const [c, setC] = useState(crew);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function save() {
    setBusy(true); setErr("");
    const r = await saveCrew(c).catch(() => ({ ok: false }));
    setBusy(false);
    if (r.ok) onSaved(); else setErr(r.error === "needs_db" ? J("needs_db") : J("e_save"));
  }
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal jb-dialog" role="dialog" aria-modal="true" aria-labelledby="jb-c-h" onClick={(e) => e.stopPropagation()}>
        <h4 id="jb-c-h">{c.id ? c.name : J("crew_add")}</h4>
        <div className="jb-form">
          <label className="field"><span>{J("crew_name")}</span><input className="input" maxLength={60} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></label>
          <label className="field"><span>{J("crew_members")}</span><input className="input" maxLength={200} value={c.members} onChange={(e) => setC({ ...c, members: e.target.value })} /></label>
          <label className="field jb-color"><span>{J("crew_color")}</span><input type="color" value={c.color} onChange={(e) => setC({ ...c, color: e.target.value })} /></label>
          {c.id && <label className="check"><input type="checkbox" checked={!c.active} onChange={(e) => setC({ ...c, active: !e.target.checked })} /><span className="toggle-pill" aria-hidden="true" /><span className="txt">{J("crew_off")}</span></label>}
        </div>
        {err && <p className="jb-err" role="alert">{err}</p>}
        <div className="jb-acts"><span className="jb-sp" /><button type="button" className="btn ghost" onClick={onClose}>{J("cancel")}</button><button type="button" className="btn primary" disabled={busy || !c.name.trim()} onClick={save}>{J("save")}</button></div>
      </div>
    </div>
  );
}

