"use client";
// app/(app)/projects/[id]/VisitLine.jsx — the crew's next visit to this address, and the way to plan or move one: in the
// Installation step of a job (JobSteps.jsx), and for the technical visit before the offer is signed (SurveyPart.jsx).
import { useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { jt } from "../../../../lib/jobText.js";
import { fmtDate, fmtTime } from "../../../../lib/tz.js";
import VisitDialog, { visitForm } from "../../jobs/VisitDialog.jsx";

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

/** data: lib/jobActions.js loadJobSteps; survey: the technical visit only, else every other kind. */
export default function VisitLine({ projectId, lang, data, survey = false, onChanged }) {
  const J = (k, v) => jt(k, lang, v);
  const loc = LOCS[lang] || "ro-RO";
  const [form, setForm] = useState(null);
  const [now] = useState(() => new Date().toISOString());
  if (!data || data.needsDb) return null;
  const mine = data.visits.filter((v) => (v.kind === "survey") === survey);
  const next = mine.find((v) => v.ends_at >= now);
  const last = next || mine[mine.length - 1] || null;
  const crew = last && data.crews.find((c) => c.id === last.crew_id);
  return (
    <div className="js-inv">
      <CalendarDays size={16} aria-hidden="true" />
      <p>{last ? <><b>{J("k_" + last.kind)}</b>, {fmtDate(last.starts_at, loc, { weekday: "short", day: "numeric", month: "short" })}, {fmtTime(last.starts_at, loc)}{crew ? `, ${crew.name}` : ""}</> : J("js_no_visit")}</p>
      {next ? <button type="button" className="btn ghost sm" onClick={() => setForm(visitForm(next))}>{J("edit")}</button>
        : data.crews.some((c) => c.active) ? <button type="button" className="btn ghost sm" onClick={() => setForm({ ...visitForm(null, data), project_id: projectId, ...(survey ? { kind: "survey", from: "10:00", to: "11:00" } : {}) })}>{J("add_visit")}</button>
          : <Link className="btn ghost sm" href="/jobs?view=week">{J("crew_add")}</Link>}
      {form && <VisitDialog lang={lang} form={form} crews={data.crews} jobs={null} onClose={() => setForm(null)} onSaved={() => { setForm(null); onChanged?.(); }} />}
    </div>
  );
}
