"use client";
// components/WorkflowRail.jsx — where one quote stands on the planned line
// (lib/workflow.js), as a compact strip for the quote editor: one step per
// stage, the stage it has reached, why the next step is next, who holds the
// ball, days in the stage against its stated rule, and the next action as a
// button that does it.
//
// Every step is a button. Tapping one opens that step's own panel: when it was
// done (and, for a tick this screen set, an undo), or the actions that record
// it right here (lib/workflow.js stageFixes). A red step, one never recorded
// although later steps were, is fixed the same way. The panel starts on the
// step that is next, so the strip still reads as "do this now" at a glance.
//
// Self-contained: it loads its own data through a server action
// (getProjectWorkflow in lib/workflowActions.js, RLS-scoped) and runs its own
// actions through the same server actions the rest of the app uses
// (setInstallStep, setGridFile, createProposal, markProjectWon in
// lib/actions.js). The root carries id="workflow", so a deep link
// /projects/<id>#workflow (the dashboard's and the projects list's next-step
// links) lands on it.
//
// Props
//   projectId   string, required    the quote's id
//   lang        "en"|"ro"|"ru"|"uk"  interface language (default "en")
//   status      string               the quote's status as the editor knows it;
//                                    a change reloads the rail (e.g. after "Mark won")
//   refreshKey  any                  bump it to reload after an edit elsewhere on the page
//   onAction    (action) => boolean | Promise<boolean>
//               optional; called first for every action. Return true to say
//               "handled" (e.g. send -> the editor's own share modal, invoice ->
//               its proforma modal, won -> its own status save) and the rail
//               only reloads. Action shapes:
//                 { type: "send" | "copy_link" | "invoice" | "won" | "portfolio", projectId }
//                 { type: "step", projectId, step, done? }      install checklist key (done: false = untick)
//                 { type: "grid", projectId, stage, operator?, clear? }  grid-file stage (clear = remove its date)
//                 { type: "link", href } and { type: "tel", phone } are plain links
//   onChange    ({ installProgress?, gridFile?, proposalCode? }) => void
//               optional; called after the rail itself changed the quote, with
//               what the server returned, so the editor can refresh its own
//               install checklist and grid-file cards (they keep local state).
//
// It also re-reads itself when the window regains focus (back from the
// invoice tab) and when AddToPortfolio announces a change for this quote
// (the "voltmira:workflow" window event), so the two need no wiring.
import "./workflow.css";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getProjectWorkflow, addReading } from "../lib/workflowActions.js";
import { queueAction } from "../lib/offlineQueue.js";
import { isNetworkError } from "../lib/offline.js";
import { setInstallStep, setGridFile, markProjectWon } from "../lib/actions.js";
import { sendOffer } from "../lib/sendOffer.js";
import { wt, describe, stageName, actLabel } from "../lib/workflowText.js";
import { phaseGroups } from "../lib/workflow.js";
import { t } from "../lib/i18n.js";
import { mdDayKey, fmtDate } from "../lib/tz.js";
import { LOCALE } from "../lib/relTime.js";

const DEPOSITS = [30, 50, 0];
/** Today on the installer's wall clock, the day a grid stage is marked done. */
const today = () => mdDayKey(Date.now());
/** Two actions that do the same thing are shown once. */
const sig = (a) => (a ? [a.type, a.step || a.stage || a.phone || a.href || "", a.done === false || a.clear ? "undo" : ""].join(":") : "");

// hideSend: the rail sits under the Offer step's own Send button, so it does not offer a second one
export default function WorkflowRail({ projectId, lang = "en", status, refreshKey, onAction, onChange, hideSend = false }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [invOpen, setInvOpen] = useState(false);
  const [readOpen, setReadOpen] = useState(false);   // "Enter a reading" form
  const [readMonth, setReadMonth] = useState(() => mdDayKey(Date.now()).slice(0, 7));
  const [readKwh, setReadKwh] = useState("");
  // the step whose panel is open; null = the step that is next
  const [sel, setSel] = useState(null);
  // the phase whose steps are shown under the four phases; null = none, the card stays short
  const [phaseOpen, setPhaseOpen] = useState(null);

  // Re-read where the quote stands; state is only set once the answer is in.
  const load = useCallback(() => getProjectWorkflow(projectId).then(
    (r) => { if (r && r.ok) { setData(r); setFailed(false); } else setFailed(true); },
    () => setFailed(true),
  ), [projectId]);

  useEffect(() => { load(); }, [load, status, refreshKey]);
  // "Enter the reading" from the reading alert (?reading=1): the form opens once the rail is in
  useEffect(() => {
    let alive = true;
    try {
      if (new URLSearchParams(location.search).get("reading") === "1") {
        load().then(() => { if (alive) { setReadOpen(true); document.getElementById("workflow")?.scrollIntoView({ block: "start" }); } });
      }
    } catch { /* no window */ }
    return () => { alive = false; };
  }, [load]);
  // Back from the invoice tab (the number is drawn there) or another window,
  // or the portfolio card changed this quote: re-read.
  useEffect(() => {
    const onFocus = () => { load(); };
    const onChanged = (e) => { if (!e.detail || e.detail.projectId === projectId) load(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("voltmira:workflow", onChanged);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("voltmira:workflow", onChanged);
    };
  }, [load, projectId]);

  async function run(a) {
    if (!a || busy) return;
    setMsg(null);
    if (onAction) {
      let handled = false;
      try { handled = (await onAction(a)) === true; } catch { handled = false; }
      if (handled) { await load(); if (a.type === "won") setMsg({ ok: true, text: wt("rl_saved", lang) }); return; }
    }
    if (a.type === "invoice") { setInvOpen((v) => !v); return; }
    if (a.type === "reading") { setReadOpen((v) => !v); return; }
    if (a.type === "portfolio") {
      // the portfolio card lives in the quote's "job" tab: opened first, then scrolled to
      window.dispatchEvent(new CustomEvent("vm-quote-view", { detail: "job" }));
      setTimeout(() => {
        const el = document.getElementById("portfolio");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        else router.push("/portfolios");
      }, 60);
      return;
    }
    const undo = a.done === false || a.clear;
    setBusy(true);
    try {
      if (a.type === "step") {
        const prog = await setInstallStep(projectId, a.step, a.done !== false);
        onChange?.({ installProgress: prog || null });
      } else if (a.type === "grid") {
        const file = await setGridFile(projectId, a.clear
          ? { stage: a.stage, date: null }
          : { stage: a.stage, date: today(), ...(a.operator ? { operator: a.operator } : {}) });
        onChange?.({ gridFile: file || null });
      } else if (a.type === "won") {
        await markProjectWon(projectId);
      } else if (a.type === "send" || a.type === "copy_link") {
        const code = await sendOffer(projectId);
        const url = `${window.location.origin}/p/${code}`;
        try { await navigator.clipboard?.writeText(url); } catch { /* the link is shown below either way */ }
        setMsg({ ok: true, text: `${wt("rl_copied", lang)}: ${url}` });
        onChange?.({ proposalCode: code });
      }
      await load();
      router.refresh();
      if (a.type === "step" || a.type === "grid" || a.type === "won") setMsg({ ok: true, text: wt(undo ? "rl_undone" : "rl_saved", lang) });
    } catch (e) {
      // no signal: a step or a grid stage waits on the device and is sent when the signal is back
      const queued = isNetworkError(e) && (a.type === "step"
        ? queueAction("installStep", [projectId, a.step, a.done !== false])
        : a.type === "grid" ? queueAction("gridFile", [projectId, a.clear ? { stage: a.stage, date: null } : { stage: a.stage, date: today(), ...(a.operator ? { operator: a.operator } : {}) }]) : false);
      setMsg(queued ? { ok: true, text: t("offline_queued", lang) } : { ok: false, text: wt("rl_failed", lang) });
    } finally {
      setBusy(false);
    }
  }

  const w = data?.wf || null;

  if (!w) {
    return (
      <section id="workflow" className="card wfr" aria-busy={!failed}>
        <div className="wfr-head"><h3>{wt("rl_title", lang)}</h3></div>
        <ol className="wfr-phases" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <li key={i}><span className="wfr-phase wfr-phase-skel" /></li>)}
        </ol>
        {failed ? (
          <p className="wfr-msg bad" role="alert">
            {wt("rl_error", lang)}{" "}
            <button type="button" className="btn ghost sm" onClick={() => { setFailed(false); load(); }}>{wt("rl_retry", lang)}</button>
          </p>
        ) : (
          <div className="wfr-skel"><span className="sr">{wt("rl_loading", lang)}</span></div>
        )}
      </section>
    );
  }

  const d = describe(w, lang);
  const loc = LOCALE[lang] || "en-GB";
  const dateOf = (at) => fmtDate(String(at).length === 10 ? at + "T12:00:00Z" : at, loc, { day: "numeric", month: "long" });
  const tip = (s) => {
    const name = stageName(s.id, lang, w.market, true);
    const extra = s.state === "done" && s.at
      ? ", " + wt("rl_done_on", lang, { date: fmtDate(String(s.at).length === 10 ? s.at + "T12:00:00Z" : s.at, loc, { day: "numeric", month: "short" }) })
      : s.optional ? ` (${wt("rl_optional", lang)})` : "";
    return name + extra;
  };
  const groups = phaseGroups(w.stages, { target: w.target || null });
  const targetId = w.target || null;
  const openId = sel && w.stages.some((s) => s.id === sel) ? sel : targetId;
  const open = w.stages.find((s) => s.id === openId) || null;
  const onTarget = !open || open.id === targetId;

  function actionEl(a, label, primary) {
    if (!a || !label) return null;
    const cls = "btn sm " + (primary ? "primary" : "ghost");
    if (a.type === "tel") return <a key={sig(a)} className={cls} href={`tel:${String(a.phone).replace(/\s+/g, "")}`}>{label}</a>;
    if (a.type === "link") return <Link key={sig(a)} className={cls} href={a.href}>{label}</Link>;
    return (
      <button key={sig(a)} type="button" className={cls} disabled={busy} aria-busy={busy} onClick={() => run(a)}
        aria-expanded={a.type === "invoice" ? invOpen : undefined}>
        {label}
      </button>
    );
  }

  // The panel's buttons. On the step that is next: the workflow's next action
  // and its alternative first (they know about a hot client or a planned
  // follow-up), then any other way to record the step. Elsewhere: the step's
  // own fixes, or, on a done step, the undo.
  const buttons = [];
  if (onTarget && w.next) {
    if (w.next.act && !(hideSend && w.next.act.type === "send")) buttons.push({ a: w.next.act, label: d.next });
    if (w.next.alt && !(hideSend && w.next.alt.type === "send")) buttons.push({ a: w.next.alt, label: d.alt || actLabel(w.next.altKey, null, lang) });
  }
  if (open) {
    for (const f of open.fix || []) {
      if (buttons.some((b) => sig(b.a) === sig(f.act))) continue;
      if (hideSend && f.act?.type === "send") continue;
      buttons.push({ a: f.act, label: actLabel(f.key, f.vars, lang) });
    }
  }

  let stateLine = "";
  if (open && !onTarget) {
    if (open.state === "done") stateLine = open.at ? wt("rs_done", lang, { date: dateOf(open.at) }) : wt("rs_done0", lang);
    else if (open.state === "gap") stateLine = wt("rs_gap", lang);
    else if (open.state === "skipped") stateLine = wt("rs_skipped", lang);
    else if (!(open.fix || []).length) stateLine = wt("rs_auto", lang);
    else stateLine = wt("rs_todo", lang);
  }

  return (
    <section id="workflow" className="card wfr" aria-labelledby="wfr-h" aria-busy={busy}>
      <div className="wfr-head">
        <h3 id="wfr-h">{wt("rl_title", lang)}</h3>
        <span className="wfr-badges">
          {w.financingReady && <span className="wfr-badge ready" title={wt("rl_ready_h", lang)}>{wt("rl_ready", lang)}</span>}
          {(data.portfolios || []).map((pf) => (
            <Link key={pf.id} className="wfr-badge pf" href={`/portfolios/${pf.id}`}>{wt("rl_in_pf", lang, { name: pf.name || wt("ap_title", lang) })}</Link>
          ))}
        </span>
      </div>

      {/* four phases, each with one small segment per step; a phase opens its steps under the row */}
      <ol className="wfr-phases" aria-label={wt("rl_title", lang)}>
        {groups.map((g) => (
          <li key={g.phase}>
            <button type="button" className={`wfr-phase ${w.lost ? "todo" : g.state}${phaseOpen === g.phase ? " on" : ""}`}
              aria-expanded={phaseOpen === g.phase} aria-controls="wfr-chips"
              onClick={() => { setPhaseOpen(phaseOpen === g.phase ? null : g.phase); setSel(null); setMsg(null); setInvOpen(false); }}>
              <span className="wfr-ph-top">
                <b>{wt("ph_" + g.phase, lang)}</b>
                {!w.lost && <span className="wfr-ph-n">{g.done}/{g.total}</span>}
              </span>
              <span className="wfr-ph-segs" aria-hidden="true">
                {g.steps.map((st) => <i key={st.id} className={`wfr-seg ${st.state}${st.optional ? " opt" : ""}${st.id === openId ? " on" : ""}`} />)}
              </span>
            </button>
          </li>
        ))}
      </ol>

      {phaseOpen && (
        <div id="wfr-chips" className="wfr-chips">
          {(groups.find((g) => g.phase === phaseOpen)?.steps || []).map((st) => (
            <button key={st.id} type="button" className={`wfr-chip ${st.state}${st.optional ? " opt" : ""}${st.id === openId ? " on" : ""}`}
              title={tip(st)} aria-pressed={st.id === openId} aria-controls="wfr-panel"
              onClick={() => { setSel(st.id === targetId ? null : st.id); setMsg(null); setInvOpen(false); }}>
              <i className={`wfr-seg ${st.state}${st.optional ? " opt" : ""}`} aria-hidden="true" />{stageName(st.id, lang, w.market)}
              <span className="sr">{tip(st)}</span>
            </button>
          ))}
        </div>
      )}

      {/* the step that is next (or the one picked), on one line, with what does it */}
      <div id="wfr-panel" className={"wfr-next" + (onTarget && w.stuck ? " stuck" : "") + (open && open.state === "gap" ? " gap" : "")} aria-live="polite">
        <div className="wfr-next-tx">
          {onTarget ? (
            <>
              {/* "Next:" before the step's name, so "Offer sent" beside "Draft, not sent yet" reads as the step to do, not as done */}
              <b className="wfr-stage">{open ? <>{open.state !== "done" && <span className="wfr-next-k">{wt("rl_next", lang)}: </span>}{stageName(open.id, lang, w.market, true)}</> : d.stageLong}</b>
              {d.why && <span className="wfr-why" title={d.why}>{d.why}</span>}
              {d.wait && <span className={"wfr-pill w-" + w.waitingOn}>{d.wait}</span>}
              {d.days && <span className="wfr-pill">{d.days}</span>}
              {d.stuck && <span className="wfr-pill stuck" title={d.stuck}>{d.stuck}</span>}
            </>
          ) : (
            <>
              <b className="wfr-stage">{stageName(open.id, lang, w.market, true)}</b>
              <span className="wfr-why" title={stateLine}>{stateLine}</span>
              {open.undo && <span className="wfr-undo-h">{wt("rs_undo_h", lang)}</span>}
            </>
          )}
        </div>
        <div className="wfr-acts">
          {buttons.map((b, i) => actionEl(b.a, b.label, i === 0))}
          {!onTarget && open?.undo && actionEl(open.undo, wt("do_undo", lang), false)}
          {onTarget && !w.next && !w.lost && !buttons.length && <span className="wfr-done">{wt("rl_done_all", lang)}</span>}
          {!onTarget && targetId && (
            <button type="button" className="btn sm link wfr-back" onClick={() => { setSel(null); setMsg(null); }}>{wt("rl_back", lang)}</button>
          )}
        </div>
      </div>

      {readOpen && (
        <form className="wfr-read" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true); setMsg(null);
          const r = await addReading(projectId, readMonth, readKwh).catch(() => ({ ok: false }));
          setBusy(false);
          if (!r?.ok) { setMsg({ ok: false, text: wt("rl_failed", lang) }); return; }
          setReadOpen(false); setReadKwh("");
          setMsg({ ok: true, text: wt("rd_saved", lang) });
          await load(); router.refresh();
        }}>
          <b>{wt("rd_h", lang)}</b>
          <label htmlFor={`rd-m-${projectId}`}>{wt("rd_month", lang)}
            <input id={`rd-m-${projectId}`} className="input" type="month" value={readMonth} max={mdDayKey(Date.now()).slice(0, 7)} onChange={(e) => setReadMonth(e.target.value)} required />
          </label>
          <label htmlFor={`rd-k-${projectId}`}>{wt("rd_kwh", lang)}
            <input id={`rd-k-${projectId}`} className="input" inputMode="decimal" value={readKwh} onChange={(e) => setReadKwh(e.target.value.replace(/[^\d.,]/g, ""))} required />
          </label>
          <small>{wt("rd_hint", lang)}</small>
          <span className="wfr-read-acts">
            <button type="submit" className="btn primary sm" disabled={busy || !readKwh}>{wt("rd_save", lang)}</button>
            <button type="button" className="btn ghost sm" onClick={() => setReadOpen(false)}>{wt("rd_cancel", lang)}</button>
          </span>
        </form>
      )}
      {invOpen && (
        <div className="wfr-inv" role="group" aria-label={wt("rl_inv_pick", lang)}>
          <b>{wt("rl_inv_pick", lang)}</b>
          {DEPOSITS.map((pct) => (
            <a key={pct} className="btn ghost sm" target="_blank" rel="noopener noreferrer"
              href={`/projects/${projectId}/invoice${pct > 0 ? `?deposit=${pct}` : ""}`}
              onClick={() => setInvOpen(false)}>
              {pct > 0 ? `${pct}%` : wt("rl_inv_full", lang)}
            </a>
          ))}
        </div>
      )}
      {msg && <p className={"wfr-msg " + (msg.ok ? "ok" : "bad")} role="status">{msg.text}</p>}
    </section>
  );
}
