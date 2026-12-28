"use client";
// InstallationStep.jsx — the install itself: the week calendar and crews,
// the materials the job needs, the on-site checklist, photos from
// site, the client's signature and the handover certificate. `touch` tells
// the workspace a checklist tick or a signature was saved, so the journey
// line above updates at once.
import { useState } from "react";
import { emptyText } from "../../../../../../lib/emptyValue.js";
import Link from "next/link";
import { X, Check, FileText, Users, Boxes, CalendarDays, ListChecks, Camera, PenLine, ChevronLeft, ChevronRight, Gauge } from "lucide-react";
import {
  tx, protRows, downloadStudioDoc, DocReveal, useToast, useFmt, fmtDate, jobName, workspace, useStudioJobs, EquipmentNote,
  WEEK_KEY, installKey, readJSON, writeJSON,
} from "../../../studio-kit.jsx";
import { weekDays, cleanWeek, planJob, dayKey } from "../../../../../../lib/studioWeek.js";
import { MEASURES, measured, measuredAll } from "../../../../../../lib/handover.js";
import { PhotoGallery } from "./PhotoCapture.jsx";
import SignaturePad from "./SignaturePad.jsx";
import { stringLayout } from "../../../../../../lib/studioSystem.js";

// the demo's crews and planned jobs; a real workspace has its own crews (Jobs, in the menu) and starts with an empty calendar
const SAMPLE_CREWS = [
  { id: "a", name: "Echipa A", members: "Vadim, Sergiu", color: "var(--green)" },
  { id: "b", name: "Echipa B", members: "Ion, Petru, Radu", color: "var(--amber)" },
];
const SAMPLE_WEEK = [
  { day: 0, client: "Elena Ciobanu", loc: "Botanica", kw: 8, crewId: "b" },
  { day: 1, client: "Andrei Postică", loc: "Strășeni", kw: 5, crewId: "a" },
  { day: 2, client: "Hala AgroNord", loc: "Chișinău", kw: 120, crewId: "b" },
  { day: 3, client: "Igor Pîslaru", loc: "Bălți", kw: 6.5, crewId: "a" },
];
const FIELD_STEPS = ["fld_arrive", "fld_mount", "fld_dc", "fld_ac", "fld_test"];
const FLD_LABEL = {
  fld_arrive: { en: "On site", ro: "Sosit la fața locului", ru: "На объекте", uk: "На об’єкті" },
  fld_mount: { en: "Rails + panels mounted", ro: "Șine + panouri montate", ru: "Рейлы + панели установлены", uk: "Рейки + панелі змонтовано" },
  fld_dc: { en: "DC strings + isolator", ro: "Șiruri DC + separator", ru: "Цепочки DC + разъединитель", uk: "DC-стрінги + роз’єднувач" },
  fld_ac: { en: "Inverter + AC board", ro: "Invertor + tablou AC", ru: "Инвертор + щит AC", uk: "Інвертор + щит AC" },
  fld_test: { en: "First power + readings", ro: "Prima pornire + măsurători", ru: "Первый пуск + замеры", uk: "Перший пуск + вимірювання" },
};

export default function InstallationStep({ job, patch = () => {}, derived, lang, touch = () => {} }) {
  const t = (o) => tx(o, lang);
  const [toast, fire] = useToast();
  const { NUM } = useFmt();
  const { sys, layout } = derived;
  const kw = +job.kw || 0;
  const { company, demo, crews: ownCrews } = workspace();
  const crews = demo && !ownCrews.length ? SAMPLE_CREWS : ownCrews;
  const { jobs } = useStudioJobs();

  const BLANK_STEPS = { fld_arrive: false, fld_mount: false, fld_dc: false, fld_ac: false, fld_test: false };
  const jobKey = installKey(job.id);
  const [steps, setSteps] = useState(() => readJSON(jobKey, { steps: BLANK_STEPS }).steps || BLANK_STEPS);
  const [signatureUrl, setSignatureUrl] = useState(() => readJSON(jobKey, {}).signatureDataUrl || null);
  const signed = !!signatureUrl;
  const saveInstall = (patch) => { writeJSON(jobKey, { ...readJSON(jobKey, {}), ...patch }); touch(); };
  const toggleStep = (s) => { const n = { ...steps, [s]: !steps[s] }; setSteps(n); saveInstall({ steps: n }); };
  const handleSignature = (dataUrl) => {
    setSignatureUrl(dataUrl);
    // `signed` stays a real boolean alongside the image — jobStageContext /
    // isStepDone (the Job Hub pipeline + Workspace stepper) only ever read
    // that flag, not the image, so both must be written together.
    const today = dayKey(new Date());
    saveInstall({ signatureDataUrl: dataUrl, signed: !!dataUrl, signedAt: dataUrl ? today : null });
    // the system is live from its handover: the fleet waits for its first full month from here, and the warranties start
    patch({ commissionedAt: dataUrl ? job.commissionedAt || today : undefined });
    if (dataUrl) fire(t({ en: "Client signature captured", ro: "Semnătura clientului înregistrată", ru: "Подпись клиента получена", uk: "Підпис клієнта отримано" }));
  };

  const panel = sys.panel;
  const { modules } = layout;
  // what is ready for this job: ticked by whoever checks the store. The stock figures of the example catalog said "in stock" for everybody.
  const [ready, setReady] = useState(() => readJSON(jobKey, {})?.materials || {});
  const toggleReady = (k) => { const n = { ...ready, [k]: !ready[k] }; setReady(n); saveInstall({ materials: n }); };
  const mats = [
    { k: "panel", label: tx({ ro: `Panou ${panel.brand} ${panel.watt} W × ${modules}`, en: `${panel.brand} ${panel.watt} W panel × ${modules}`, ru: `Панель ${panel.brand} ${panel.watt} Вт × ${modules}`, uk: `Панель ${panel.brand} ${panel.watt} Вт × ${modules}` }, lang) },
    { k: "inverter", label: tx({ ro: `Invertor ${sys.inverter.brand} ${NUM(sys.inverter.kw, 1)} kW × ${layout.inverters}`, en: `${sys.inverter.brand} ${NUM(sys.inverter.kw, 1)} kW inverter × ${layout.inverters}`, ru: `Инвертор ${sys.inverter.brand} ${NUM(sys.inverter.kw, 1)} кВт × ${layout.inverters}`, uk: `Інвертор ${sys.inverter.brand} ${NUM(sys.inverter.kw, 1)} кВт × ${layout.inverters}` }, lang) },
    ...((+job.batteryKwh || 0) > 0 ? [{ k: "battery", label: tx({ ro: `Baterie ${sys.battery.brand} ${NUM(+job.batteryKwh, 1)} kWh`, en: `${sys.battery.brand} battery ${NUM(+job.batteryKwh, 1)} kWh`, ru: `Батарея ${sys.battery.brand} ${NUM(+job.batteryKwh, 1)} кВт·ч`, uk: `Батарея ${sys.battery.brand} ${NUM(+job.batteryKwh, 1)} кВт·год` }, lang) }] : []),
    { k: "mount", label: tx({ ro: `Structură montaj ${sys.mount.brand}`, en: `${sys.mount.brand} mounting`, ru: `Крепёж ${sys.mount.brand}`, uk: `Кріплення ${sys.mount.brand}` }, lang) },
    { k: "cable", label: tx({ ro: "Cablu DC/AC + protecții", en: "DC/AC cable + protections", ru: "Кабель DC/AC + защиты", uk: "Кабель DC/AC + захист" }, lang) },
  ];
  const missing = mats.filter((m) => !ready[m.k]).length;
  const doneN = FIELD_STEPS.filter((s) => steps[s]).length;

  // Measured on site and typed in. The certificate used to print the same six "measured" values for every job.
  const [meas, setMeas] = useState(() => readJSON(jobKey, {})?.measures || {});
  const setMeasure = (k, v) => { const n = { ...meas, [k]: v }; setMeas(n); saveInstall({ measures: n }); };
  const limits = { maxDcV: layout.maxDcV };
  const complete = doneN === FIELD_STEPS.length && measuredAll(meas, limits);
  const HANDED = [
    tx({ ro: "Manual de utilizare și acces la portalul de monitorizare", en: "User manual and monitoring-portal access", ru: "Руководство и доступ к порталу мониторинга", uk: "Інструкція та доступ до порталу моніторингу" }, lang),
    tx({ ro: "Certificate de garanție (module, invertor, montaj)", en: "Warranty certificates (modules, inverter, workmanship)", ru: "Гарантийные сертификаты (модули, инвертор, монтаж)", uk: "Гарантійні сертифікати (модулі, інвертор, монтаж)" }, lang),
    tx({ ro: "Schema electrică monofilară (as-built)", en: "Single-line diagram (as-built)", ru: "Однолинейная схема (as-built)", uk: "Однолінійна схема (as-built)" }, lang),
    tx({ ro: "Declarația de conformitate a electricianului", en: "Electrician's declaration of conformity", ru: "Декларация электрика о соответствии", uk: "Декларація електрика про відповідність" }, lang),
  ];

  const [installs, setInstalls] = useState(() => cleanWeek(readJSON(WEEK_KEY, demo ? SAMPLE_WEEK : []), { samples: demo, jobIds: new Set(jobs.map((j) => j.id)) })
    .map((x) => (demo && (x.crewId === "a" || x.crewId === "b") ? { ...x, crewId: crews[x.crewId === "a" ? 0 : 1]?.id || null } : x)));
  const [week, setWeek] = useState(0);
  const days = weekDays(week);
  const [plan, setPlan] = useState({ date: dayKey(new Date()), crewId: crews[0]?.id || "" });
  const persistWeek = (n) => { setInstalls(n); writeJSON(WEEK_KEY, n); touch(); };
  const crewOf = (x) => crews.find((c) => c.id === x?.crewId) || null;
  const mine = installs.find((x) => x.jobId === job.id) || null;
  const addActive = () => {
    if (!plan.date) return;
    persistWeek(planJob(installs, { date: plan.date, jobId: job.id, client: jobName(job, lang), loc: String(job.address || "").split(",")[0], kw: +kw.toFixed(1), crewId: plan.crewId || null }));
    fire(t({ en: `Planned for ${dayName(plan.date)}`, ro: `Programat ${dayName(plan.date)}`, ru: `Запланировано: ${dayName(plan.date)}`, uk: `Заплановано: ${dayName(plan.date)}` }));
  };
  const dayName = (d) => fmtDate(d + "T12:00:00", lang, { weekday: "short", day: "numeric", month: "short" });
  const delInstall = (x) => { persistWeek(installs.filter((y) => y !== x)); fire(t({ en: "Install removed", ro: "Montaj eliminat", ru: "Монтаж убран", uk: "Монтаж прибрано" })); };
  const certNo = (job.ref || job.id).replace(/^(VM|job)-?/, "");
  const signedDate = readJSON(jobKey, {})?.signedAt || null;

  return (
    <>
      {toast}

      <div className="ws-sec">
        <div className="ws-sec-h"><CalendarDays size={16} aria-hidden="true" />{t({ en: "Install calendar", ro: "Calendarul montajelor", ru: "Календарь монтажа", uk: "Календар монтажу" })}
          {mine && <span className="ws-aside ws-good">{t({ en: "This job:", ro: "Lucrarea aceasta:", ru: "Этот объект:", uk: "Цей об’єкт:" })} {dayName(mine.date)}</span>}
        </div>
        <div className="ws-row">
          <input type="date" value={plan.date} onChange={(e) => setPlan((p) => ({ ...p, date: e.target.value }))} className="ws-input" style={{ width: "auto" }}
            aria-label={t({ en: "Day", ro: "Ziua", ru: "День", uk: "День" })} />
          {crews.length > 0 && (
            <select value={plan.crewId} onChange={(e) => setPlan((p) => ({ ...p, crewId: e.target.value }))} className="ws-select" style={{ width: "auto" }}
              aria-label={t({ en: "Crew", ro: "Echipa", ru: "Бригада", uk: "Бригада" })}>
              {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <button type="button" onClick={addActive} className="btn primary sm" disabled={!plan.date}>
            {mine ? t({ en: "Move this job here", ro: "Mută lucrarea aici", ru: "Перенести сюда", uk: "Перенести сюди" }) : t({ en: "Plan this job", ro: "Programează lucrarea", ru: "Запланировать", uk: "Запланувати" })}
          </button>
          <span className="ws-grow" />
          <span style={{ display: "flex", gap: 6, whiteSpace: "nowrap" }}>
          <button type="button" className="btn ghost sm" onClick={() => setWeek((w) => w - 1)} aria-label={t({ en: "Week before", ro: "Săptămâna dinainte", ru: "Предыдущая неделя", uk: "Попередній тиждень" })}><ChevronLeft size={15} /></button>
          <button type="button" className="btn ghost sm" onClick={() => setWeek(0)} disabled={week === 0}>{t({ en: "This week", ro: "Săptămâna aceasta", ru: "Эта неделя", uk: "Цей тиждень" })}</button>
          <button type="button" className="btn ghost sm" onClick={() => setWeek((w) => w + 1)} aria-label={t({ en: "Week after", ro: "Săptămâna următoare", ru: "Следующая неделя", uk: "Наступний тиждень" })}><ChevronRight size={15} /></button>
          </span>
        </div>
        <div className="ws-week">
          {days.map((d) => {
            const dayJobs = installs.filter((x) => x.date === d);
            return (
              <div key={d} className="ws-day">
                <div className="ws-day-top"><span>{dayName(d)}</span>{dayJobs.length > 0 && <em>{dayJobs.length}</em>}</div>
                <div className="ws-day-list">
                  {dayJobs.length === 0 && <div className="ws-day-empty">{t({ en: "Free", ro: "Liber", ru: "Свободно", uk: "Вільно" })}</div>}
                  {dayJobs.map((x, i) => (
                    <div key={i} className="ws-slot" style={{ "--crew": crewOf(x)?.color || "var(--green)" }}>
                      <button type="button" onClick={() => delInstall(x)} className="ws-x" aria-label={`${t({ en: "Remove", ro: "Elimină", ru: "Убрать", uk: "Прибрати" })}: ${x.client}`}><X size={12} /></button>
                      <b>{x.client}</b>
                      <span>{[x.loc, `${NUM(x.kw, 1)} kW`].filter(Boolean).join(", ")}</span>
                      {crewOf(x) && <em>{crewOf(x).name}</em>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="ws-cols">
        <div className="ws-sec">
          <div className="ws-sec-h"><Users size={16} aria-hidden="true" />{t({ en: "Crews", ro: "Echipe", ru: "Бригады", uk: "Бригади" })}</div>
          {crews.length ? (
            <div className="ws-list">
              {crews.map((c) => (
                <div key={c.id} className="ws-item">
                  <span className="ws-dot" style={{ background: c.color }} aria-hidden="true" />
                  <div><b>{c.name}</b><small>{c.members}</small></div>
                  <span className="ws-aside">{installs.filter((x) => x.crewId === c.id && days.includes(x.date)).length} {t({ en: "this week", ro: "în săptămâna arătată", ru: "на неделе", uk: "на тижні" })}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="ws-sec-note">{t({ en: "No crews yet. Add them in Jobs, and they show up here.", ro: "Nicio echipă încă. Adaugă-le în Lucrări și apar aici.", ru: "Бригад пока нет. Добавьте их в разделе «Объекты», и они появятся здесь.", uk: "Бригад поки немає. Додайте їх у розділі «Об’єкти», і вони з’являться тут." })}{" "}
              <Link href="/jobs" style={{ color: "var(--green)", fontWeight: 650 }}>{t({ en: "Open Jobs", ro: "Deschide Lucrări", ru: "Открыть", uk: "Відкрити" })}</Link></p>
          )}
        </div>
        <div className="ws-sec">
          <div className="ws-sec-h"><Boxes size={16} aria-hidden="true" />{t({ en: "Materials", ro: "Materiale", ru: "Материалы", uk: "Матеріали" })}</div>
          <div className="ws-checks">
            {mats.map((m) => (
              <button key={m.k} type="button" onClick={() => toggleReady(m.k)} className={"ws-check" + (ready[m.k] ? " done" : "")} aria-pressed={!!ready[m.k]}>
                <span className="box" aria-hidden="true">{ready[m.k] && <Check size={13} strokeWidth={3} />}</span>
                <span className="lbl">{m.label}</span>
              </button>
            ))}
          </div>
          <p className="ws-sec-note">{missing ? t({ en: `Tick what is ready: ${missing} left.`, ro: `Bifează ce e pregătit: mai ${missing === 1 ? "e una" : `sunt ${missing}`}.`, ru: `Отметьте готовое: осталось ${missing}.`, uk: `Позначте готове: залишилося ${missing}.` }) : t({ en: "Everything is ready for the site.", ro: "Totul e pregătit pentru montaj.", ru: "Всё готово к монтажу.", uk: "Усе готово до монтажу." })}</p>
        </div>
      </div>

      <div className="ws-sec">
        <div className="ws-sec-h"><ListChecks size={16} aria-hidden="true" />{t({ en: "Site checklist", ro: "Lista de pe teren", ru: "Чек-лист на объекте", uk: "Чек-лист на об’єкті" })}<span className="ws-aside">{doneN}/5</span></div>
        <div className="ws-progress" aria-hidden="true"><i style={{ width: (doneN / 5) * 100 + "%" }} /></div>
        <div className="ws-checks">
          {FIELD_STEPS.map((s) => (
            <button key={s} type="button" onClick={() => toggleStep(s)} className={"ws-check" + (steps[s] ? " done" : "")} aria-pressed={steps[s]}>
              <span className="box" aria-hidden="true">{steps[s] && <Check size={13} strokeWidth={3} />}</span>
              <span className="lbl">{FLD_LABEL[s][lang] || FLD_LABEL[s].en}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="ws-sec">
        <div className="ws-sec-h"><Gauge size={16} aria-hidden="true" />{t({ en: "Measurements", ro: "Măsurători", ru: "Измерения", uk: "Вимірювання" })}</div>
        <p className="ws-sec-note">{t({ en: "Type what you measured: it is printed on the handover certificate. What is left empty is printed as not measured.", ro: "Scrie ce ai măsurat: apare în procesul-verbal. Ce rămâne gol apare ca nemăsurat.", ru: "Впишите измеренное: оно печатается в акте. Пустое печатается как не измеренное.", uk: "Впишіть виміряне: воно друкується в акті. Порожнє друкується як не виміряне." })}</p>
        <div className="ws-cols-3">
          {MEASURES.map((q) => (
            <div key={q.k}>
              <label className="ws-label" htmlFor={"ws-m-" + q.k}>{t(q.label)}{q.unit ? `, ${q.unit}` : ""}</label>
              {q.pass ? (
                <select id={"ws-m-" + q.k} className="ws-select" value={meas[q.k] || ""} onChange={(e) => setMeasure(q.k, e.target.value)}>
                  <option value="">{t({ en: "Not tested", ro: "Neverificat", ru: "Не проверено", uk: "Не перевірено" })}</option>
                  <option value="ok">{t(q.pass)}</option>
                  <option value="bad">{t({ en: "Failed", ro: "Nu a trecut", ru: "Не пройдено", uk: "Не пройдено" })}</option>
                </select>
              ) : (
                <input id={"ws-m-" + q.k} className="ws-input" inputMode="decimal" value={meas[q.k] || ""} maxLength={12} onChange={(e) => setMeasure(q.k, e.target.value)} />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="ws-sec">
        <div className="ws-sec-h"><Camera size={16} aria-hidden="true" />{t({ en: "Photos from site", ro: "Poze de pe teren", ru: "Фото с объекта", uk: "Фото з об’єкта" })}</div>
        <PhotoGallery jobId={job.id} group="install" addLabel={t({ en: "Add photo", ro: "Adaugă poză", ru: "Добавить фото", uk: "Додати фото" })} />
      </div>

      <div className="ws-sec">
        <div className="ws-sec-h"><PenLine size={16} aria-hidden="true" />{t({ en: "Client signature", ro: "Semnătura clientului", ru: "Подпись клиента", uk: "Підпис клієнта" })}
          {signed && <span className="ws-aside ws-good">{t({ en: "Signed on site", ro: "Semnat pe teren", ru: "Подписано на объекте", uk: "Підписано на об’єкті" })}</span>}
        </div>
        <SignaturePad initialValue={signatureUrl} onChange={handleSignature}
          placeholder={t({ en: "Sign here with a finger, stylus or mouse", ro: "Semnați aici cu degetul, cu stylusul sau cu mouse-ul", ru: "Подпишите здесь пальцем, стилусом или мышью", uk: "Підпишіть тут пальцем, стилусом або мишею" })}
          clearLabel={t({ en: "Clear", ro: "Șterge", ru: "Очистить", uk: "Очистити" })} />
      </div>

      <div className="ws-actions">
        <button type="button" onClick={() => downloadStudioDoc("proces-verbal-" + certNo, undefined, { kind: "protocol", ref: job.id })} className="btn ghost sm">
          <FileText size={15} aria-hidden="true" /> {t({ en: "Handover certificate: print or PDF", ro: "Proces-verbal: printează sau PDF", ru: "Акт приёмки: печать или PDF", uk: "Акт приймання: друк або PDF" })}
        </button>
      </div>

      <EquipmentNote job={job} lang={lang} />
      <DocReveal lang={lang}>
        <div className="pv-doc">
          <div className="doc-co">{company.legal ? company.legal + ", " : ""}{fmtDate(new Date(), lang)}, {tx({ ro: "proces-verbal de recepție", en: "commissioning record", ru: "акт приёмки", uk: "акт приймання" }, lang)}</div>
          <h1>{tx({ ro: "Proces-verbal de punere în funcțiune", en: "Commissioning & handover certificate", ru: "Акт ввода в эксплуатацию и приёмки", uk: "Акт введення в експлуатацію та приймання" }, lang)}</h1>
          <p className="doc-sub">{jobName(job, lang)}{job.address ? ", " + job.address : ""}</p>
          <div className="doc-grid" style={{ marginTop: 10 }}>
            <div className="doc-kv"><span>{tx({ ro: "Nr. proces-verbal", en: "Certificate no.", ru: "№ акта", uk: "№ акта" }, lang)}</span><b>PV-{certNo}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Nr. contract", en: "Contract no.", ru: "№ договора", uk: "№ договору" }, lang)}</span><b>{job.contractNo || emptyText(lang)}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Data recepției", en: "Handover date", ru: "Дата приёмки", uk: "Дата приймання" }, lang)}</span><b>{signedDate ? fmtDate(signedDate + "T12:00:00", lang) : emptyText(lang)}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Loc", en: "Place", ru: "Место", uk: "Місце" }, lang)}</span><b>{job.address || emptyText(lang)}</b></div>
          </div>

          <h2>{tx({ ro: "Părți", en: "Parties", ru: "Стороны", uk: "Сторони" }, lang)}</h2>
          <div className="doc-grid">
            <div className="doc-kv"><span>{tx({ ro: "Instalator", en: "Installer", ru: "Установщик", uk: "Монтажник" }, lang)}</span><b>{company.legal || emptyText(lang)}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Atestat", en: "Licence", ru: "Аттестат", uk: "Атестат" }, lang)}</span><b>{job.atestat || readJSON("voltmira_studio_doc", {})?.atestat || emptyText(lang)}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Beneficiar", en: "Beneficiary", ru: "Получатель", uk: "Отримувач" }, lang)}</span><b>{jobName(job, lang)}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Echipa de montaj", en: "Install crew", ru: "Бригада", uk: "Бригада" }, lang)}</span><b>{crewOf(mine)?.members || crewOf(mine)?.name || emptyText(lang)}</b></div>
          </div>

          <h2>{tx({ ro: "Instalația", en: "The installation", ru: "Установка", uk: "Установка" }, lang)}</h2>
          <div className="doc-grid">
            <div className="doc-kv"><span>{tx({ ro: "Putere instalată", en: "Installed power", ru: "Мощность", uk: "Потужність" }, lang)}</span><b>{NUM(kw, 1)} kW{(+job.batteryKwh || 0) > 0 ? `, ${NUM(+job.batteryKwh, 1)} kWh` : ""}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Module", en: "Modules", ru: "Модули", uk: "Модулі" }, lang)}</span><b>{modules} × {panel.watt} W, {panel.brand}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Invertor", en: "Inverter", ru: "Инвертор", uk: "Інвертор" }, lang)}</span><b>{layout.inverters > 1 ? layout.inverters + " × " : ""}{sys.inverter.brand} {sys.inverter.model}, {sys.inverter.phases === 1 ? "1~ 230 V" : "3~ 400 V"}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Structură de montaj", en: "Mounting", ru: "Крепёж", uk: "Кріплення" }, lang)}</span><b>{sys.mount.brand}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Configurație șiruri", en: "String layout", ru: "Схема цепочек", uk: "Схема стрінгів" }, lang)}</span><b>{stringLayout(layout)} {tx({ ro: "module", en: "modules", ru: "модулей", uk: "модулів" }, lang)}</b></div>
            <div className="doc-kv"><span>{tx({ ro: "Contor", en: "Meter", ru: "Счётчик", uk: "Лічильник" }, lang)}</span><b>{tx({ ro: "bidirecțional, 4 cadrane", en: "bidirectional, 4-quadrant", ru: "двунаправленный", uk: "двонаправлений" }, lang)}</b></div>
          </div>

          <h2>{tx({ ro: "Verificări la punere în funcțiune", en: "Commissioning checks", ru: "Проверки при вводе", uk: "Перевірки під час введення" }, lang)}</h2>
          <table>
            <tbody>
              {FIELD_STEPS.map((s) => (
                <tr key={s}>
                  <td>{FLD_LABEL[s][lang] || FLD_LABEL[s].en}</td>
                  <td className="r" style={{ width: 130 }}><b style={{ color: steps[s] ? "var(--green)" : "var(--amber-ink)" }}>{steps[s] ? tx({ ro: "efectuat", en: "done", ru: "выполнено", uk: "виконано" }, lang) : tx({ ro: "în curs", en: "pending", ru: "в процессе", uk: "у процесі" }, lang)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2>{tx({ ro: "Măsurători electrice", en: "Electrical measurements", ru: "Электрические измерения", uk: "Електричні вимірювання" }, lang)}</h2>
          <table>
            <thead><tr><th>{tx({ ro: "Verificare", en: "Test", ru: "Проверка", uk: "Перевірка" }, lang)}</th><th className="r">{tx({ ro: "Limită", en: "Limit", ru: "Предел", uk: "Межа" }, lang)}</th><th className="r">{tx({ ro: "Măsurat", en: "Measured", ru: "Измерено", uk: "Виміряно" }, lang)}</th></tr></thead>
            <tbody>
              {MEASURES.map((q) => {
                const r = measured(q, meas[q.k], limits);
                return (
                  <tr key={q.k}><td>{t(q.label)}</td><td className="r dim">{q.limit ? q.limit(limits) : t(q.pass)}</td>
                    <td className="r"><b style={{ color: r.ok == null ? "#777" : r.ok ? "var(--green)" : "#B4472F" }}>{r.ok == null ? tx({ ro: "nemăsurat", en: "not measured", ru: "не измерено", uk: "не виміряно" }, lang) : q.pass ? (r.ok ? t(q.pass) : tx({ ro: "nu a trecut", en: "failed", ru: "не пройдено", uk: "не пройдено" }, lang)) : `${r.text} ${q.unit}`}</b></td></tr>
                );
              })}
            </tbody>
          </table>
          {!demo && <p className="doc-note">{tx({ ro: "Valorile măsurate se trec la punerea în funcțiune.", en: "The measured values are filled in at commissioning.", ru: "Измеренные значения вносятся при вводе в эксплуатацию.", uk: "Виміряні значення вносять під час введення в експлуатацію." }, lang)}</p>}

          <h2>{tx({ ro: "Reglaje protecție de interfață (SR EN 50549-1)", en: "Interface protection settings (SR EN 50549-1)", ru: "Уставки защиты интерфейса (SR EN 50549-1)", uk: "Уставки захисту інтерфейсу (SR EN 50549-1)" }, lang)}</h2>
          <table>
            <thead><tr><th>{tx({ ro: "Funcție", en: "Function", ru: "Функция", uk: "Функція" }, lang)}</th><th className="r">{tx({ ro: "Prag", en: "Setting", ru: "Уставка", uk: "Уставка" }, lang)}</th><th className="r">{tx({ ro: "Timp", en: "Time", ru: "Время", uk: "Час" }, lang)}</th></tr></thead>
            <tbody>
              {protRows(["ru", "uk", "en"].includes(lang) ? lang : "ro").slice(0, 5).map((p, i) => (
                <tr key={i}><td>{p.fn}</td><td className="r dim">{p.set}</td><td className="r">{p.time}</td></tr>
              ))}
            </tbody>
          </table>

          <h2>{tx({ ro: "Documente predate beneficiarului", en: "Documents handed to the beneficiary", ru: "Переданные документы", uk: "Передані документи" }, lang)}</h2>
          <ul className="doc-list">
            {HANDED.map((h, i) => <li key={i}>{h}</li>)}
          </ul>

          <p className="doc-note">{!complete ? tx({
            ro: "Document de completat: nu toate verificările și măsurătorile de mai sus sunt făcute și în limite.",
            en: "To be completed: not every check and measurement above is done and within its limit.",
            ru: "Документ не завершён: не все проверки и измерения выше выполнены и в пределах нормы.",
            uk: "Документ не завершено: не всі перевірки та вимірювання вище виконано й вони в межах норми.",
          }, lang) : tx({
            ro: "Invertorul deține funcție anti-insularizare (LoM); prima pornire și măsurătorile au fost efectuate conform SR EN 50549-1 și IEC 60364-6. Instalația a fost verificată și predată în stare de funcționare, iar beneficiarul a fost instruit privind operarea și oprirea de urgență.",
            en: "The inverter has loss-of-mains (anti-islanding) protection; first power and measurements were performed per SR EN 50549-1 and IEC 60364-6. The installation was verified and handed over in working order, and the beneficiary was instructed on operation and emergency shutdown.",
            ru: "Инвертор имеет защиту от островного режима (LoM); первый пуск и измерения выполнены по SR EN 50549-1 и IEC 60364-6. Установка проверена и передана в рабочем состоянии, получатель проинструктирован по эксплуатации и аварийному отключению.",
            uk: "Інвертор має захист від острівного режиму (LoM); перший пуск і вимірювання виконано за SR EN 50549-1 та IEC 60364-6. Установку перевірено й передано в робочому стані, отримувача проінструктовано щодо експлуатації та аварійного вимкнення.",
          }, lang)}</p>
          <div className="doc-sign">
            <div>{tx({ ro: "Instalator autorizat (nume, semnătură, ștampilă)", en: "Authorised installer (name, signature, stamp)", ru: "Уполномоченный установщик (имя, подпись, печать)", uk: "Уповноважений монтажник (ім’я, підпис, печатка)" }, lang)}</div>
            <div>
              {signed ? (
                <>
                  <img src={signatureUrl} alt="" style={{ height: 40, display: "block", marginBottom: 2 }} />
                  {jobName(job, lang)}{tx({ ro: ", semnat pe teren", en: ", signed on site", ru: ", подписано на объекте", uk: ", підписано на об’єкті" }, lang)}
                </>
              ) : tx({ ro: "Beneficiar (nume, semnătură)", en: "Beneficiary (name, signature)", ru: "Получатель (имя, подпись)", uk: "Отримувач (ім’я, підпис)" }, lang)}
            </div>
          </div>
        </div>
      </DocReveal>

      <style dangerouslySetInnerHTML={{ __html: `
        .pv-doc td.r,.pv-doc th.r{text-align:right;font-variant-numeric:tabular-nums}
        .pv-doc td.dim{color:#6b6b6b;font-size:10.5px}
        .pv-doc .doc-fill{display:inline-block;width:84px;height:14px;border-bottom:1px solid #999}
        .pv-doc .doc-list{margin:2px 0 6px;padding-left:18px;font-size:11.5px;color:#333;line-height:1.6}
        .pv-doc .doc-list li{margin:0 0 2px}
      ` }} />
    </>
  );
}
