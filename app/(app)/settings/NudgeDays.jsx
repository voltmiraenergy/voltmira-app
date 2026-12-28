"use client";
// app/(app)/settings/NudgeDays.jsx — the days a reminder goes out after an offer is sent, right under the switch that turns
// the reminders on (Settings, Notifications). Until 2026-12-26 they were on the Estimate page tab, away from their switch.
// Loaded and saved through lib/leadSettings.js with its own button, owner only.
import { useEffect, useState } from "react";
import { loadLeadSettings, saveLeadSettings } from "../../../lib/leadSettings.js";
import { qft } from "../../../lib/quoteFastText.js";

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

export default function NudgeDays({ lang }) {
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { loadLeadSettings().then((r) => setS(r?.error ? { error: r.error } : r)).catch(() => setS({ error: "load" })); }, []);
  if (!s) return <p className="set-note st-sub" aria-busy="true">{qft("loading", lang)}</p>;
  if (s.error) return <p className="set-note st-sub">{qft("err_save_failed", lang)}</p>;

  const locked = !s.isOwner || s.needsDb;
  const days = [...new Set(s.nudgeDays.filter((d) => d > 0))].sort((a, b) => a - b);
  const list = days.length ? new Intl.ListFormat(LOCS[lang] || "en-GB", { type: "conjunction" }).format(days.map(String)) : "";
  async function save() {
    setBusy(true); setMsg("");
    const r = await saveLeadSettings({ nudgeDays: s.nudgeDays }).catch(() => ({ ok: false, error: "save_failed" }));
    setBusy(false);
    setMsg(r.ok ? qft("saved", lang) : qft(r.error === "needs_db" ? "needs_db" : r.error === "owner_only" ? "owner_only" : "err_" + r.error, lang));
  }
  return (
    <div className="st-sub" role="group" aria-label={qft("nudge_h", lang)}>
      <div className="set-grid">
        {[0, 1, 2].map((i) => (
          <div key={i} className="field">
            <label htmlFor={"esN-" + i}>{qft("nudge_n", lang, { n: i + 1 })}</label>
            <input className="input" id={"esN-" + i} type="number" min="1" max="60" disabled={locked} value={s.nudgeDays[i] ?? ""}
              onChange={(e) => { const d = [...s.nudgeDays]; d[i] = e.target.value === "" ? undefined : Number(e.target.value); setS({ ...s, nudgeDays: d.filter((x) => x != null) }); setMsg(""); }} />
          </div>
        ))}
      </div>
      {days.length > 0 && <p className="set-note st-note-tight">{qft("nudge_preview", lang, { d: list })}</p>}
      {!locked && <button type="button" className="dx-btn" disabled={busy} onClick={save}>{busy ? qft("saving", lang) : qft("nudge_save", lang)}</button>}
      {(msg || s.needsDb) && <p className="set-note st-note-tight" role="status">{msg || qft("needs_db", lang)}</p>}
    </div>
  );
}
