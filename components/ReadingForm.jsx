"use client";
// components/ReadingForm.jsx — a month's production typed from the inverter's app or the meter: on a finished job's list
// of steps (JobSteps.jsx) and on the workflow rail, opened by the reading alert's link (?reading=1#workflow).
import { useState } from "react";
import { addReading } from "../lib/workflowActions.js";
import { wt } from "../lib/workflowText.js";
import { mdDayKey } from "../lib/tz.js";

/** Did the page open from the reading alert's link? */
export const askedForReading = () => { try { return new URLSearchParams(location.search).get("reading") === "1"; } catch { return false; } };

export default function ReadingForm({ projectId, lang, onClose, onSaved }) {
  const now = mdDayKey(Date.now()).slice(0, 7);
  const [month, setMonth] = useState(now);
  const [kwh, setKwh] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  return (
    <form className="wfr-read" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true); setErr(false);
      const r = await addReading(projectId, month, kwh).catch(() => ({ ok: false }));
      setBusy(false);
      if (r?.ok) onSaved(); else setErr(true);
    }}>
      <b>{wt("rd_h", lang)}</b>
      <label htmlFor={`rd-m-${projectId}`}>{wt("rd_month", lang)}
        <input id={`rd-m-${projectId}`} className="input" type="month" value={month} max={now} onChange={(e) => setMonth(e.target.value)} required />
      </label>
      <label htmlFor={`rd-k-${projectId}`}>{wt("rd_kwh", lang)}
        <input id={`rd-k-${projectId}`} className="input" inputMode="decimal" value={kwh} onChange={(e) => setKwh(e.target.value.replace(/[^\d.,]/g, ""))} required />
      </label>
      <small>{wt("rd_hint", lang)}</small>
      {err && <p className="wfr-msg bad" role="alert">{wt("rl_failed", lang)}</p>}
      <span className="wfr-read-acts">
        <button type="submit" className="btn primary sm" disabled={busy || !kwh}>{wt("rd_save", lang)}</button>
        <button type="button" className="btn ghost sm" onClick={onClose}>{wt("rd_cancel", lang)}</button>
      </span>
    </form>
  );
}
