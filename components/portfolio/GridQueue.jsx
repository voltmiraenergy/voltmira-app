"use client";
// components/portfolio/GridQueue.jsx: who already holds a connection approval
// or waits for one round a plant's site, and at the substation chosen, from
// Moldelectrica's two public lists (/api/grid-queue). Shown in the plant's grid
// section (GridPanel.jsx), which draws the same projects on its map. Nothing is
// shown where the switch is off or the site is outside Moldova. Not saved with
// the plant.
import { useState } from "react";
import { gt } from "../../lib/gridToolsText.js";
import { num as fnum } from "../../lib/portfolioFormat.js";
import { QUEUE_KM } from "../../lib/gridQueue.js";

const SHOWN = 6;
const LOCALE = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };
/** "2027-04-14" as "14.04.2027" in the reader's own order. */
export const dayText = (k, lang) => new Date(`${k}T12:00:00Z`).toLocaleDateString(LOCALE[lang] || "en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export default function GridQueue({ id, lang = "en", data, km, onKm, pointName = "" }) {
  const [all, setAll] = useState(false);
  const q = data?.queue;
  if (!q) return null;
  const mw = (v) => fnum(v, lang, v < 10 ? 2 : 1);
  const rows = all ? q.rows : q.rows.slice(0, SHOWN);
  const at = data.at;
  return (
    <div className="gr-area gq">
      <div className="gq-h">
        <h5 id={`gq-${id}`}>{gt("q_h", lang)}</h5>
        <div className="pk-base" role="group" aria-label={gt("q_km", lang)}>
          {QUEUE_KM.map((k) => <button key={k} type="button" className={"btn ghost sm" + (km === k ? " on" : "")} aria-pressed={km === k} onClick={() => { setAll(false); onKm(k); }}>{gt("q_km_v", lang, { km: k })}</button>)}
        </div>
      </div>
      {q.old != null && <p className="pf-warn">{gt("q_old", lang, { x: q.old })}</p>}
      <p className="pl-line">{q.rows.length ? gt("q_sum", lang, { km: q.km, n: q.approved.n, mw: mw(q.approved.mw), w: q.waiting.n, wmw: mw(q.waiting.mw) }) : gt("q_none", lang, { km: q.km })}
        {q.lapsed.n > 0 ? ` ${gt("q_lapsed", lang, { x: q.lapsed.n, mw: mw(q.lapsed.mw) })}` : ""}</p>
      {at && pointName && <p className="pl-line"><b>{gt("q_at", lang, { point: pointName, n: at.approved.n, mw: mw(at.approved.mw), w: at.waiting.n, wmw: mw(at.waiting.mw) })}</b></p>}
      {q.overloaded.length > 0 && <p className="pf-warn">{gt("q_over", lang, { x: q.overloaded.join(", ") })}</p>}
      {rows.length > 0 && (
        <div className="pf-scroll">
          <table className="pf-t gq-t" aria-labelledby={`gq-${id}`}>
            <thead><tr><th>{gt("q_c_place", lang)}</th><th>{gt("q_c_what", lang)}</th><th className="r">MW</th><th>{gt("q_c_point", lang)}</th><th>{gt("q_c_state", lang)}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.state[0] + r.no} className={"gq-" + r.state}>
                  <td><b>{r.place}</b><small>{gt("q_km_v", lang, { km: fnum(r.km, lang, r.km < 10 ? 1 : 0) })}</small></td>
                  <td>{r.tech.map((t) => gt("q_t_" + t, lang)).join(", ")}</td>
                  <td className="r nw">{mw(r.mw)}</td>
                  <td>{r.ptKind === "line" ? gt("q_line", lang, { x: r.pt }) : r.pt}<small>{r.kv ? `${r.kv} kV` : ""}</small></td>
                  <td>{gt("q_s_" + r.state, lang, { d: dayText(r.state === "waiting" ? r.asked : r.until, lang) })}<small>{gt("q_no", lang, { no: r.no })}{r.flex ? `, ${gt("q_flex", lang)}` : ""}</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q.rows.length > SHOWN && <button type="button" className="btn ghost sm" aria-expanded={all} onClick={() => setAll(!all)}>{all ? gt("q_less", lang) : gt("q_all", lang, { x: q.rows.length })}</button>}
      {all && q.more > 0 && <small className="pf-hint">{gt("q_more", lang, { x: q.more })}</small>}
      {rows.some((r) => r.mw === 0) && <small className="pf-hint">{gt("q_zero", lang)}</small>}
      <small className="pf-hint">{gt("q_note", lang)}</small>
      <small className="pf-hint">{gt("q_src", lang)}{" "}
        <a href={q.urls.register} target="_blank" rel="noopener noreferrer">{gt("q_src_reg", lang, { d: dayText(q.asOf, lang) })}</a>,{" "}
        <a href={q.urls.waitlist} target="_blank" rel="noopener noreferrer">{gt("q_src_wait", lang, { d: dayText(q.waitAsOf, lang) })}</a></small>
    </div>
  );
}
