"use client";
// app/(app)/projects/[id]/OfferHistory.jsx: in the "link to the client" window, the offer's versions (newest first,
// what changed in each, which one the client sees and which one they signed, each openable as it was sent) and what
// the client did with it: the PDF downloads and a decline with its reason (lib/offerPreviewActions.js offerHistory).
// Before add-proposal-versions.sql it says the history is not kept, never that it is.
import { useEffect, useState } from "react";
import { offerHistory } from "../../../../lib/offerPreviewActions.js";
import { ovt } from "../../../../lib/offerVersionText.js";
import { numFor } from "../../../../lib/money.js";

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

export default function OfferHistory({ projectId, lang, tick = 0 }) {
  const [d, setD] = useState(null);
  useEffect(() => { offerHistory(projectId).then(setD).catch(() => setD({ error: "load" })); }, [projectId, tick]);
  if (!d || d.error || !d.code) return null;
  const nf = numFor(lang);
  const day = (iso) => new Date(iso).toLocaleDateString(LOCS[lang] || "ro-RO", { day: "numeric", month: "short", year: "numeric" });
  const change = (c) => (c.k === "kw" || c.k === "batt" || c.k === "cons")
    ? ovt("ch_" + c.k, lang, { a: nf(c.from ?? 0, c.k === "cons" ? 0 : 1), b: nf(c.to ?? 0, c.k === "cons" ? 0 : 1) })
    : ovt("ch_" + c.k, lang);

  return (
    <div className="oh">
      <h5 className="oh-h">{ovt("hist_h", lang)}</h5>
      {d.missing ? <p className="sub" role="note">{ovt("hist_needs_db", lang)}</p> : (
        <ol className="oh-list">
          {d.versions.map((v) => (
            <li key={v.version}>
              <div className="oh-row">
                <b>{ovt("v_n", lang, { n: v.version })}</b>
                <span className="oh-day">{day(v.at)}</span>
                {v.accepted ? <span className="oh-tag is-signed">{ovt("hist_accepted", lang)}</span> : v.current ? <span className="oh-tag">{ovt("hist_current", lang)}</span> : null}
                <a className="oh-open" href={`/offer-preview/${projectId}?v=${v.version}`} target="_blank" rel="noopener noreferrer">{ovt("hist_view", lang)}</a>
              </div>
              <p className="oh-what">
                {v.changes === null ? ovt("hist_first", lang)
                  : v.changes.length === 0 ? ovt("hist_same", lang)
                    : ovt("hist_changed", lang, { list: v.changes.map(change).join(", ") })}
              </p>
            </li>
          ))}
        </ol>
      )}
      <h5 className="oh-h">{ovt("ev_h", lang)}</h5>
      <p className="sub">{d.pdf > 0 ? ovt("ev_pdf", lang, { n: d.pdf }) : ovt("ev_pdf_none", lang)}</p>
      {d.declines.map((x, i) => (
        <p key={i} className="oh-dec" role="note">
          {ovt("ev_declined", lang, { d: day(x.at) })}. {ovt("ev_reason", lang, { r: ovt("dr_" + x.r, lang) })}{x.n ? `. «${x.n}»` : ""}
        </p>
      ))}
      <style>{`
        .app .oh{margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
        .app .oh-h{margin:12px 0 6px;font-size:14px}
        .app .oh-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
        .app .oh-row{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;font-size:13.5px}
        .app .oh-day{color:var(--muted)}
        .app .oh-tag{font-size:12.5px;color:var(--green);font-weight:600}
        .app .oh-tag.is-signed{color:var(--ink)}
        .app .oh-open{margin-left:auto;font-size:13px;color:var(--green);font-weight:600}
        .app .oh-what{margin:2px 0 0;font-size:13px;color:var(--muted);overflow-wrap:anywhere}
        .app .oh-dec{margin:6px 0 0;padding:6px 10px;border-left:3px solid var(--amber, #D99A42);font-size:13px;overflow-wrap:anywhere}
      `}</style>
    </div>
  );
}
