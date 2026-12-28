"use client";
// app/(app)/projects/[id]/JobStock.jsx — "Stock for this job", under the installation checklist (lib/stockFollow.js):
// the units the signed job holds in the catalog's stock until it is installed, then what left the stock at the
// installation. Shown only while the catalog is on and the job has products whose stock is tracked. It re-reads
// itself when the checklist or the grid file announces a change to this quote (the "voltmira:workflow" window
// event), when the editor's own copy of the steps changes, and when the window regains focus.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { jobStockState } from "../../../../lib/stockActions.js";
import { ot } from "../../../../lib/opsText.js";

export default function JobStock({ projectId, lang, refreshKey }) {
  const [d, setD] = useState(null);
  const load = useCallback(() => jobStockState(projectId).then((r) => { if (r && r.ok) setD(r); }, () => {}), [projectId]);

  useEffect(() => { load(); }, [load, refreshKey]);
  useEffect(() => {
    const onChanged = (e) => { if (!e.detail || e.detail.projectId === projectId) load(); };
    const onFocus = () => { load(); };
    window.addEventListener("voltmira:workflow", onChanged);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("voltmira:workflow", onChanged);
      window.removeEventListener("focus", onFocus);
    };
  }, [load, projectId]);

  return <JobStockView d={d} lang={lang} projectId={projectId} />;
}

/** The card itself, from what jobStockState answered (lib/stockActions.js); nothing while there is nothing to say. */
export function JobStockView({ d, lang, projectId }) {
  if (!d || !d.on || !d.lines || !d.lines.length) return null;
  const anyTaken = d.lines.some((l) => l.taken != null);
  const note = d.needsDb ? ot("st_needs_db", lang)
    : d.installed ? ot(anyTaken ? "st_job_out" : "st_job_none", lang)
    : ot("st_job_reserved", lang);

  return (
    <section className="card jst" aria-labelledby={`jst-h-${projectId}`}>
      <header className="jst-head">
        <h3 id={`jst-h-${projectId}`}>{ot("st_job_h", lang)}</h3>
        <Link className="btn ghost sm" href="/catalog">{ot("st_open_catalog", lang)}</Link>
      </header>
      <p className="jst-note">{note}</p>
      <ul className="jst-lines">
        {d.lines.map((l) => {
          const shown = d.installed && l.taken != null ? l.taken : l.need;
          const part = d.installed && l.taken != null && l.taken < l.need;
          const short = !d.installed && l.have != null && l.have < l.need;
          // the others left the stock and this one did not (its count could not be changed): say so
          const missed = d.installed && anyTaken && l.taken == null && !d.needsDb;
          return (
            <li key={l.id}>
              <span className="jst-name">{l.name}</span>
              <span className="jst-qty">{ot("st_qty", lang, { n: shown })}</span>
              {part && <small className="jst-warn">{ot("st_taken_part", lang, { qty: l.taken, need: l.need })}</small>}
              {short && <small className="jst-warn">{ot("st_short", lang, { have: l.have, need: l.need })}</small>}
              {missed && <small className="jst-warn">{ot("st_not_taken", lang)}</small>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
