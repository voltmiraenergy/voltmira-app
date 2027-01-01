"use client";
// components/portfolio/LayoutFiles.jsx: a plant's site plan as a KML file for a
// map and a DXF drawing for CAD (lib/layoutExport.js), made in the browser from
// the plan as it stands. Shown under the plan (LayoutPanel.jsx).
import { Download } from "lucide-react";
import { layoutKml, layoutDxf, planCrs } from "../../lib/layoutExport.js";
import { slug } from "../../lib/gridLetter.js";
import { downloadFile } from "../../lib/download.js";
import { gt } from "../../lib/gridToolsText.js";

export default function LayoutFiles({ pl, lang = "en" }) {
  const file = `${slug(pl.name)}-plan`;
  return (
    <div className="ly-files">
      <h5>{gt("f_h", lang)}</h5>
      <div className="pl-row">
        <button type="button" className="btn ghost sm" onClick={() => downloadFile(layoutKml(pl, lang), "application/vnd.google-earth.kml+xml", `${file}.kml`)}><Download size={14} aria-hidden="true" />{gt("f_kml", lang)}</button>
        <button type="button" className="btn ghost sm" onClick={() => downloadFile(layoutDxf(pl, lang), "image/vnd.dxf", `${file}.dxf`)}><Download size={14} aria-hidden="true" />{gt("f_dxf", lang)}</button>
      </div>
      <small className="pf-hint">{gt("f_p", lang, { crs: planCrs(pl)?.name || "" })} {gt("f_note", lang)}</small>
    </div>
  );
}
