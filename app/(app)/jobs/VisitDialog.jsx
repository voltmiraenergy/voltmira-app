"use client";
// app/(app)/jobs/VisitDialog.jsx — plan or move a crew's visit: from the crews' week (JobsView.jsx) and from the job's own
// page (JobSteps.jsx). Warns of a double booking and emails the client unless its switch is off (lib/jobActions.js saveVisit).
import "./jobs.css";
import { useState } from "react";
import AppPortal from "../../../components/AppPortal.jsx";
import { VISIT_KINDS } from "../../../lib/crewVisits.js";
import { jt } from "../../../lib/jobText.js";
import { dayKeyOf, fmtDate, fmtTime } from "../../../lib/tz.js";
import { saveVisit, deleteVisit } from "../../../lib/jobActions.js";

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

/** A visit as the form holds it: an existing one, or a new one. No job is picked for you: the first on the
 *  list used to be, and a quick save emailed that client about a visit that was not theirs. */
export function visitForm(v, data) {
  if (!v) return { id: null, project_id: "", crew_id: (data?.crews || []).find((c) => c.active)?.id || "", kind: "install", day: data?.today || "", from: "08:00", to: "16:00", note: "", notify_client: true };
  const hm = (iso) => fmtTime(iso, "ro-RO");
  return { id: v.id, project_id: v.project_id, crew_id: v.crew_id || "", kind: v.kind, day: dayKeyOf(v.starts_at), from: hm(v.starts_at), to: hm(v.ends_at), note: v.note || "", notify_client: v.notify_client !== false, notified_at: v.notified_at };
}

/** jobs: the jobs to choose from; null when the visit is for the job on screen. */
export default function VisitDialog({ lang, form: f0, crews = [], jobs = null, onClose, onSaved }) {
  const J = (k, v) => jt(k, lang, v);
  const loc = LOCS[lang] || "ro-RO";
  const [f, setF] = useState(f0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [clash, setClash] = useState(null);
  // another time or crew is checked again: the warning, and its "save anyway", were about the old one
  const set = (k) => (e) => { setClash(null); setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }); };

  async function save(force = false) {
    setBusy(true); setErr("");
    const r = await saveVisit(f, { force }).catch(() => ({ ok: false, error: "save_failed" }));
    setBusy(false);
    if (r.ok) return onSaved();
    if (r.error === "clash") {
      const list = r.clashes.map((c) => `${fmtTime(c.starts_at, loc)} ${fmtTime(c.ends_at, loc)}`).join(", ");
      setClash(J("clash", { crew: crews.find((c) => c.id === f.crew_id)?.name || "", list }));
      return;
    }
    const field = (r.fields || [])[0];
    setErr(field === "project" ? J("e_project") : field === "crew" ? J("e_crew") : field === "time" || field === "day" ? J("e_time") : r.error === "needs_db" ? J("needs_db") : r.error === "not_signed" ? J("e_not_signed") : J("e_save"));
  }
  async function remove() {
    if (!window.confirm(J("v_delete_q"))) return;
    setBusy(true); setErr("");
    const r = await deleteVisit(f.id).catch(() => null);
    setBusy(false);
    if (r?.ok) onSaved(); else setErr(J("e_delete"));
  }

  return (
    <AppPortal>
    <div className="overlay" onClick={onClose}>
      <div className="modal jb-dialog" role="dialog" aria-modal="true" aria-labelledby="jb-v-h" onClick={(e) => e.stopPropagation()}>
        <h4 id="jb-v-h">{J("visit_h")}</h4>
        <div className="jb-form">
          {jobs && <label className="field"><span>{J("v_job")}</span>
            <select className="input" value={f.project_id} onChange={set("project_id")}>
              <option value="">{J("pick")}</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}
            </select>
          </label>}
          <label className="field"><span>{J("v_crew")}</span>
            <select className="input" value={f.crew_id} onChange={set("crew_id")}>
              <option value="">{J("pick")}</option>
              {crews.filter((c) => c.active || c.id === f.crew_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field"><span>{J("v_kind")}</span>
            <select className="input" value={f.kind} onChange={set("kind")}>{VISIT_KINDS.map((k) => <option key={k} value={k}>{J("k_" + k)}</option>)}</select>
          </label>
          <div className="jb-when">
            <label className="field"><span>{J("v_day")}</span><input className="input" type="date" value={f.day} onChange={set("day")} /></label>
            <label className="field"><span>{J("v_from")}</span><input className="input" type="time" step="900" value={f.from} onChange={set("from")} /></label>
            <label className="field"><span>{J("v_to")}</span><input className="input" type="time" step="900" value={f.to} onChange={set("to")} /></label>
          </div>
          <label className="field"><span>{J("v_note")}</span><textarea className="input" rows={2} maxLength={500} value={f.note} onChange={set("note")} /></label>
          <label className="check"><input type="checkbox" checked={f.notify_client} onChange={set("notify_client")} /><span className="toggle-pill" aria-hidden="true" /><span className="txt">{J("v_notify")}</span></label>
          {f.notified_at && <p className="set-note">{J("v_told", { d: fmtDate(f.notified_at, loc, { day: "numeric", month: "short" }) })}</p>}
        </div>
        {err && <p className="jb-err" role="alert">{err}</p>}
        {clash && <p className="jb-warn" role="alert">{clash}</p>}
        <div className="jb-acts">
          {f.id && <button type="button" className="btn ghost" disabled={busy} onClick={remove}>{J("delete")}</button>}
          <span className="jb-sp" />
          <button type="button" className="btn ghost" onClick={onClose}>{J("cancel")}</button>
          {clash
            ? <button type="button" className="btn amber" disabled={busy} onClick={() => save(true)}>{J("save_anyway")}</button>
            : <button type="button" className="btn primary" disabled={busy} onClick={() => save(false)}>{J("save")}</button>}
        </div>
      </div>
    </div>
    </AppPortal>
  );
}
