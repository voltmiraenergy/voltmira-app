"use client";
// app/(app)/projects/[id]/SurveyPart.jsx — the technical visit, on the offer's Client step: when somebody goes to look at the
// roof, and what they found there (roof, shading, electrical board, photos). It came from the Atelier's own survey page
// (Studio rework, 2026-12-26). Kept in the same on-site record as the installation (SiteRecord.jsx), so the crew that comes
// to mount the system finds the notes and the photos. Notes only: they change no figure of the offer.
import "./jobsteps.css";
import { useCallback, useEffect, useState } from "react";
import { loadJobSteps } from "../../../../lib/jobActions.js";
import VisitLine from "./VisitLine.jsx";
import SiteRecord from "./SiteRecord.jsx";

export default function SurveyPart({ projectId, companyId, lang, me }) {
  const [data, setData] = useState(null);
  const load = useCallback(() => loadJobSteps(projectId).then((r) => { if (r?.ok) setData(r); }, () => {}), [projectId]);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="js-body js-survey">
      <VisitLine projectId={projectId} lang={lang} data={data} survey onChanged={load} />
      <SiteRecord part="survey" projectId={projectId} companyId={companyId} lang={lang} me={me} />
    </div>
  );
}
