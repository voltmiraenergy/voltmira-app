"use client";
// app/(app)/studio/jobs/[id]/page.jsx — the per-job hub: one page that shows
// where a job actually stands (the derived stage tracker), what's still
// outstanding (each row links straight into the tool that fixes it), the
// money position, and quick links into every operational tool — instead of
// installers having to remember which of 7 separate menu items to check.
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { PREVIEW_BASE } from "../../features.js";
import {
  useLang, tx, FeatureIcon, ClientBar,
  useStudioJobs, STAGES, jobProgress, jobMoneySummary, readJSON, writeJSON, useFmt, jobName, rememberQuote,
} from "../../studio-kit.jsx";
import { clearJobStorage } from "../../fleet-data.js";
import { clearJobPhotos } from "../../photos.js";
import QuoteLink from "./QuoteLink.jsx";
import { stageClass } from "../../stageTone.js";

const T = {
  back: { en: "All jobs", ro: "Toate lucrările", ru: "Все объекты", uk: "Усі об’єкти" },
  outstanding: { en: "Outstanding", ro: "De rezolvat", ru: "Осталось сделать", uk: "Залишилося зробити" },
  allDone: { en: "Everything's done for this job's current stage.", ro: "Totul e făcut pentru etapa curentă a lucrării.", ru: "Всё сделано для текущего этапа этого объекта.", uk: "Усе зроблено для поточного етапу цього об’єкта." },
  money: { en: "Money", ro: "Bani", ru: "Деньги", uk: "Гроші" },
  deposit: { en: "Deposit", ro: "Avans", ru: "Аванс", uk: "Аванс" },
  balance: { en: "Balance", ro: "Rest", ru: "Остаток", uk: "Залишок" },
  paidFull: { en: "Paid in full", ro: "Achitat integral", ru: "Оплачено полностью", uk: "Оплачено повністю" },
  paid: { en: "paid", ro: "plătit", ru: "оплачено", uk: "оплачено" },
  notPaid: { en: "not paid yet", ro: "neîncasat încă", ru: "пока не оплачено", uk: "ще не оплачено" },
  managePayments: { en: "Manage in Payments →", ro: "Gestionează în Încasări →", ru: "Управлять в Оплатах →", uk: "Керувати в Оплатах →" },
  tools: { en: "Tools for this job", ro: "Unelte pentru această lucrare", ru: "Инструменты для этого объекта", uk: "Інструменти для цього об’єкта" },
  notes: { en: "Notes", ro: "Notițe", ru: "Заметки", uk: "Нотатки" },
  notesPh: { en: "Anything worth remembering about this job…", ro: "Ceva de reținut despre această lucrare…", ru: "Что-то важное об этом объекте…", uk: "Щось важливе про цей об’єкт…" },
  survey: { en: "Site survey", ro: "Vizită tehnică", ru: "Техобследование", uk: "Технічне обстеження" },
  annex: { en: "Technical annex", ro: "Anexă tehnică", ru: "Техническое приложение", uk: "Технічний додаток" },
  payments: { en: "Payments", ro: "Încasări", ru: "Оплаты", uk: "Оплати" },
  schedule: { en: "Install schedule", ro: "Planificare montaj", ru: "График монтажа", uk: "Графік монтажу" },
  monitoring: { en: "Monitoring", ro: "Monitorizare", ru: "Мониторинг", uk: "Моніторинг" },
  bankability: { en: "Lender export", ro: "Export finanțator", ru: "Экспорт для кредитора", uk: "Експорт для кредитора" },
  remove: { en: "Delete this job", ro: "Șterge lucrarea", ru: "Удалить объект", uk: "Видалити об’єкт" },
  removeAsk: {
    en: "Delete “{name}” from the Workshop, with its photos, readings, signature and notes? This cannot be undone. A linked quote stays.",
    ro: "Ștergi „{name}” din Atelier, cu pozele, citirile, semnătura și notițele ei? Nu se poate reveni. Oferta legată rămâne.",
    ru: "Удалить «{name}» из Мастерской вместе с фото, показаниями, подписью и заметками? Отменить нельзя. Связанное КП останется.",
    uk: "Видалити «{name}» з Майстерні разом із фото, показниками, підписом і нотатками? Скасувати не можна. Пов’язана пропозиція залишиться.",
  },
  notFound: { en: "Job not found.", ro: "Lucrarea nu a fost găsită.", ru: "Объект не найден.", uk: "Об’єкт не знайдено." },
  openWorkspace: { en: "Open configuration workspace", ro: "Deschide spațiul de configurare", ru: "Открыть рабочее пространство", uk: "Відкрити робочий простір" },
};

export default function JobHub() {
  const { MONEY, NUM } = useFmt();
  const lang = useLang();
  const t = (o) => tx(o, lang);
  const params = useParams();
  const { jobs, activeId, selectJob, hydrated, updateJob, removeJob } = useStudioJobs();
  const router = useRouter();
  const search = useSearchParams();
  const [linkRev, setLinkRev] = useState(0);
  const job = jobs.find((j) => j.id === params.id);

  useEffect(() => { document.title = job ? `${jobName(job, lang)} | VoltMira Studio` : "VoltMira Studio"; }, [job]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (job && activeId !== job.id) selectJob(job.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);

  const [notes, setNotes] = useState("");
  useEffect(() => {
    if (job) setNotes(readJSON("voltmira_studio_notes_" + job.id, ""));
  }, [job?.id]);
  const saveNotes = (v) => { setNotes(v); if (job) writeJSON("voltmira_studio_notes_" + job.id, v); };

  // Memoized on [job]: the only way schedule/monitoring/payments state
  // changes is by navigating to that tool and back, which remounts this
  // page — so a fresh mount always recomputes regardless of this array.
  const progress = useMemo(() => (job ? jobProgress(job) : null), [job]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const money = useMemo(() => (job ? jobMoneySummary(job) : null), [job, linkRev]);
  function remove() {
    if (!window.confirm(t(T.removeAsk).replace("{name}", jobName(job, lang)))) return;
    clearJobStorage(job.id); clearJobPhotos(job.id); removeJob(job.id);
    router.push(PREVIEW_BASE);
  }

  if (!hydrated) return null;   // avoid a flash of pre-hydration default state
  if (!job) {
    return (
      <div className="pv-panel" style={{ textAlign: "center", padding: 40 }}>
        <p style={{ margin: "0 0 14px", color: "var(--muted)" }}>{t(T.notFound)}</p>
        <Link href={PREVIEW_BASE} className="btn ghost sm">{t(T.back)}</Link>
      </div>
    );
  }

  const stepState = (i) => (i < progress.index ? "done" : i === progress.index ? "current" : "");

  return (
    <>
      <Link href={PREVIEW_BASE} className="pv-back">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        {t(T.back)}
      </Link>

      <div className="pv-head" style={{ marginTop: 10 }}>
        <div className="pv-head-ic"><FeatureIcon slug="overview" size={20} /></div>
        <div className="pv-head-tx">
          <div className="pv-head-t">
            <h1>{jobName(job, lang)}</h1>
            <span className={stageClass(progress.meta.chip)}>{progress.meta.label[lang] || progress.meta.label.en}</span>
          </div>
          <p>{[job.address, `${NUM(+job.kw || 0, 1)} kW`, job.market, +job.batteryKwh > 0 ? `${NUM(+job.batteryKwh, 1)} kWh` : null].filter(Boolean).join(", ")}</p>
        </div>
        <div className="pv-head-right">
          <Link href={`${PREVIEW_BASE}/jobs/${job.id}/configure`} className="btn primary sm">{t(T.openWorkspace)}</Link>
        </div>
      </div>

      <div className="jb-tracker pv-noprint">
        {STAGES.map((s, i) => (
          <div key={s.key} className={"jb-step " + stepState(i)}>
            <span className="jb-step-dot">
              {i < progress.index ? (
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
              ) : (i + 1)}
            </span>
            <span className="jb-step-lbl">{s.label[lang] || s.label.en}</span>
          </div>
        ))}
      </div>

      <ClientBar lang={lang} startOpen={search.get("edit") === "1"} />

      <div className="pv-panel">
        <h3>{t(T.outstanding)}</h3>
        <div className="jb-todos">
          {STAGES.map((s, i) => {
            const done = i < progress.index;
            return (
              <Link key={s.key} href={`${PREVIEW_BASE}/jobs/${job.id}/configure?step=${s.step}`} className={"jb-todo" + (done ? " done" : "")}>
                <span className="jb-todo-ic">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>
                </span>
                <span className="jb-todo-tx">{done ? (s.label[lang] || s.label.en) : (s.todo[lang] || s.todo.en)}</span>
                <svg className="jb-todo-go" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              </Link>
            );
          })}
        </div>
      </div>

      {/* the quote this job belongs to (lib/studioLink.js) */}
      <QuoteLink job={job} lang={lang} onQuote={(q) => { rememberQuote(q); setLinkRev((r) => r + 1); }} onLink={(projectId) => updateJob(job.id, { projectId: projectId || undefined })} />

      <div className="pv-panel">
        <h3>{t(T.money)}</h3>
        <div className="pv-metrics">
          <div className={"pv-metric" + (money.depPaid || money.done ? " good" : " warn")}>
            <b>{MONEY(money.dep)}</b><span>{t(T.deposit)}: {money.depPaid || money.done ? t(T.paid) : t(T.notPaid)}</span>
          </div>
          <div className={"pv-metric" + (money.done ? " good" : "")}>
            <b>{money.done ? MONEY(0) : MONEY(money.bal)}</b><span>{t(T.balance)}{money.done ? ": " + t(T.paidFull) : money.depPaid ? ": " + t(T.notPaid) : ""}</span>
          </div>
        </div>
        <p style={{ margin: "12px 0 0" }}><Link href={`${PREVIEW_BASE}/payments`} className="btn ghost sm">{t(T.managePayments)}</Link></p>
      </div>

      <div className="pv-panel">
        <h3>{t(T.tools)}</h3>
        <div className="jb-tools">
          <Link href={`${PREVIEW_BASE}/payments`} className="jb-tool"><span className="jb-tool-ic"><FeatureIcon slug="payments" size={16} /></span><b>{t(T.payments)}</b></Link>
          <Link href={`${PREVIEW_BASE}/monitoring?job=${job.id}`} className="jb-tool"><span className="jb-tool-ic"><FeatureIcon slug="monitoring" size={16} /></span><b>{t(T.monitoring)}</b></Link>
          <Link href={`${PREVIEW_BASE}/bankability`} className="jb-tool"><span className="jb-tool-ic"><FeatureIcon slug="bankability" size={16} /></span><b>{t(T.bankability)}</b></Link>
        </div>
      </div>

      <div className="pv-panel">
        <h3>{t(T.notes)}</h3>
        <textarea className="pv-input" rows={3} style={{ resize: "vertical", fontFamily: "inherit" }}
          aria-label={t(T.notes)} placeholder={t(T.notesPh)} value={notes} onChange={(e) => saveNotes(e.target.value)} />
      </div>

      <p style={{ margin: "4px 0 0" }}><button type="button" className="btn ghost sm" style={{ color: "var(--red)" }} onClick={remove}>{t(T.remove)}</button></p>
    </>
  );
}
