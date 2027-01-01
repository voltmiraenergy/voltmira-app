"use client";
// app/(app)/projects/[id]/GridPower.jsx: on a quote's grid file, the power the
// operator approved, typed from its paper, beside the offer's and the roof
// drawing's (lib/powerCheck.js quotePowerCheck). Saved by GridFile.jsx in
// install_progress.gridFile.approvedKw.
import { useState } from "react";
import PowerCheck from "../../../../components/portfolio/PowerCheck.jsx";
import { quotePowerCheck } from "../../../../lib/powerCheck.js";
import { gt } from "../../../../lib/gridToolsText.js";

const read = (v) => { const n = Number(String(v).replace(",", ".").trim()); return n > 0 ? Math.round(n * 100) / 100 : null; };

export default function GridPower({ id, lang, power, approvedKw = null, pending = false, onSave }) {
  const [v, setV] = useState(approvedKw == null ? "" : String(approvedKw));
  const typed = read(v);
  return (
    <PowerCheck className="gf-pc" lang={lang} unit="kW" check={quotePowerCheck({ ...power, approvedKw })}>
      <form className="gf-pc-f" onSubmit={(e) => { e.preventDefault(); onSave(typed); }}>
        <label htmlFor={`gp-${id}`}>{gt("p_ap_label", lang)}
          <input id={`gp-${id}`} className="input" inputMode="decimal" maxLength={9} value={v} onChange={(e) => setV(e.target.value)} />
        </label>
        <button type="submit" className="btn ghost sm" disabled={pending || typed === approvedKw || (typed == null && v.trim() !== "")}>{gt("p_ap_save", lang)}</button>
      </form>
      <small>{gt("p_ap_hint", lang)}</small>
    </PowerCheck>
  );
}
