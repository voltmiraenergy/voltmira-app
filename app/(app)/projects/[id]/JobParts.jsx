"use client";
// app/(app)/projects/[id]/JobParts.jsx — the equipment step of a job (JobSteps.jsx): what the offer says to buy, line by
// line, then what the job holds in the stock while the catalogue tracks it (JobStock.jsx).
import { jt } from "../../../../lib/jobText.js";
import { bomLineText } from "../../../../lib/quoteAnalysis.js";
import JobStock from "./JobStock.jsx";

export default function JobParts({ bom, projectId, lang, refreshKey }) {
  const lines = (Array.isArray(bom) ? bom : []).filter((l) => l && l.kind !== "labour" && Number(l.qty) > 0 && bomLineText(l, lang));
  return (
    <>
      {lines.length ? (
        <ul className="js-bom">
          {lines.map((l, i) => <li key={i}><span>{bomLineText(l, lang)}</span><span>{Number(l.qty)}</span></li>)}
        </ul>
      ) : <p className="js-p">{jt("js_no_parts", lang)}</p>}
      <div className="js-part"><JobStock projectId={projectId} lang={lang} refreshKey={refreshKey} /></div>
    </>
  );
}
