"use client";
// app/(app)/projects/[id]/JobSteps.jsx — a job as one list of seven steps (lib/jobSteps.js), the Job tab of an offer.
// Each line says where the step stands and when it was done; the step being worked on is open, with everything it needs
// inside: the advance's invoice, the operator's papers, the equipment, the crew's visit and the on-site record, the
// handover. A finished step closes to one line and opens again to correct it; a step can be recorded before its turn.
// It replaced the 12-stage rail and the separate checklist on this page (Studio rework, 2026-12-26). Every change goes
// through requestChange (lib/changeClient.js), which asks first when a step issues an invoice; with no signal the step
// waits on the device (lib/offlineQueue.js).
import "./jobsteps.css";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, FileText, Hourglass } from "lucide-react";
import { jobSteps, stagesOfStep } from "../../../../lib/jobSteps.js";
import { jt } from "../../../../lib/jobText.js";
import { pt, money, dayName } from "../../../../lib/payText.js";
import { t } from "../../../../lib/i18n.js";
import { wt } from "../../../../lib/workflowText.js";
import { fmtDate, mdDayKey } from "../../../../lib/tz.js";
import { requestChange, showIssued } from "../../../../lib/changeClient.js";
import { queueAction } from "../../../../lib/offlineQueue.js";
import { isNetworkError } from "../../../../lib/offline.js";
import { loadJobSteps } from "../../../../lib/jobActions.js";
import { tagClass } from "../../../../components/ui/tagClass.js";
import ReadingForm, { askedForReading } from "../../../../components/ReadingForm.jsx";
import VisitLine from "./VisitLine.jsx";

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };
const PAY_TAG = { paid: ["ok", "s_paid"], overdue: ["bad", "s_late"], due_soon: ["warn", "s_due_soon"], open: ["warn", "s_open"] };

/**
 * @param {object} p
 * @param {object} p.project     { id, status, market, install_progress, invoice_no, client, email } as the editor holds it
 * @param {string|null} p.signedOn  the day the client signed online
 * @param {object} p.parts       what each step shows, by step: contract, permit, order, install, grid, commission
 * @param {() => Promise<boolean>} p.onSign   mark the offer signed
 * @param {(prog: object) => void} p.onProgress  the steps changed here
 */
export default function JobSteps({ project, lang, signedOn = null, parts, onSign, onProgress }) {
  const router = useRouter();
  const J = (k, v) => jt(k, lang, v);
  const P = (k, v) => pt(k, lang, v);
  const loc = LOCS[lang] || "ro-RO";
  const today = mdDayKey(Date.now());
  const [x, setX] = useState(null);         // invoices, visits, crews (lib/jobActions.js loadJobSteps)
  const [pick, setPick] = useState(null);   // the step opened by hand, while the job stands where it stood then
  const [days, setDays] = useState({});     // the day typed for a step
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [reading, setReading] = useState(false);

  const load = useCallback(() => loadJobSteps(project.id).then((r) => { if (r?.ok) setX(r); }, () => {}), [project.id]);
  useEffect(() => { load(); }, [load, project.status, project.install_progress]);
  useEffect(() => {
    const changed = (e) => { if (!e.detail || e.detail.projectId === project.id) load(); };
    window.addEventListener("focus", changed);
    window.addEventListener("voltmira:workflow", changed);
    // the reading alert's link opens the form (?reading=1)
    const at = setTimeout(() => { if (askedForReading()) setReading(true); }, 0);
    return () => { clearTimeout(at); window.removeEventListener("focus", changed); window.removeEventListener("voltmira:workflow", changed); };
  }, [load, project.id]);

  const won = project.status === "won";
  const j = jobSteps({ ...project, pay: x?.pay || null }, { today, wonDay: signedOn || x?.wonDay || null });
  const open = pick && pick.at === j.current ? pick.id : j.current;
  const toggle = (id) => { setMsg(null); setPick({ at: j.current, id: open === id ? null : id }); };
  const gst = project.install_progress?.gridFile?.stages || {};
  const stage = (step) => (x?.stages || []).find((m) => m.trigger === (step === "deposit" ? "signed" : step)) || null;
  const short = (key) => fmtDate(key + "T12:00:00Z", loc, { day: "numeric", month: "short", year: key.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" });

  async function record(step, done, date) {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await requestChange({ kind: "step", ids: [project.id], step, done, ...(done && date ? { date } : {}) });
      if (!r.ok) return;
      if (r.progress) onProgress(r.progress);
      setDays({}); setPick(null); router.refresh();
    } catch (e) {
      // no signal: the step waits on the device and is sent when the signal is back
      if (isNetworkError(e) && queueAction("installStep", done && date ? [project.id, step, done, date] : [project.id, step, done])) {
        const next = { ...(project.install_progress || {}) };
        if (done) next[step] = date || today; else delete next[step];
        onProgress(next); setMsg({ step, ok: true, text: t("offline_queued", lang) });
      } else setMsg({ step, ok: false, text: t("inst_failed", lang) });
    } finally { setBusy(false); }
  }

  /** The invoice tied to a step: what it will issue, or where the issued one stands. */
  function invoiceOf(id) {
    const m = stage(id);
    if (!m) return null;
    const v = money(m.amount_minor, m.currency, lang);
    const tag = PAY_TAG[m.state];
    return (
      <div className="js-inv">
        <FileText size={16} aria-hidden="true" />
        <p>{m.state === "planned" ? J("js_will", { n: m.n, of: m.of, v })
          : <><b>{m.invoice_no}</b>, {v}{m.state !== "paid" && m.due_on ? `, ${J("js_due", { d: dayName(m.due_on, lang) })}` : ""}</>}
        {tag && <span className={tagClass(tag[0])}>{P(tag[1])}</span>}</p>
        {m.state !== "planned" && m.state !== "paid" && m.state !== "void" && (
          <button type="button" className="btn ghost sm" onClick={() => showIssued([{ ...m, name: project.client || "" }])}>{J("js_send_pay")}</button>
        )}
      </div>
    );
  }

  /** What records the step, or corrects it. A step the grid file holds is recorded in its own stages, above. */
  function recorder(s) {
    const stages = stagesOfStep(project.market, s.id);
    if (stages.length && !(s.state === "done" && !gst[stages.filter((k) => k !== "ua_paid").pop()])) return null;
    if (s.id === "deposit" && x?.pay?.first?.paid) return null;
    const done = s.state === "done";
    const day = days[s.id] || (done ? s.at : today);
    return (
      <div className="js-act">
        <label className="js-day"><span>{J("js_day")}</span>
          <input className="input" type="date" max={today} value={day} onChange={(e) => e.target.value && setDays({ ...days, [s.id]: e.target.value })} />
        </label>
        {done ? (
          <>
            <button type="button" className="btn primary" disabled={busy || day === s.at} onClick={() => record(s.id, true, day)}>{J("js_save_day")}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => record(s.id, false)}>{J("js_undo")}</button>
          </>
        ) : (
          <button type="button" className={"btn " + (s.state === "current" ? "amber" : "ghost")} disabled={busy} aria-busy={busy} onClick={() => record(s.id, true, day)}>{J("js_do_" + s.id)}</button>
        )}
      </div>
    );
  }

  function body(s) {
    if (s.id === "contract") {
      return won
        ? parts.contract || <p className="js-p">{J("js_by_hand")}</p>
        : <><p className="js-p">{J("js_unsigned")}</p><div className="js-act"><button type="button" className="btn amber" onClick={onSign}>{J("js_do_contract")}</button></div></>;
    }
    return (
      <>
        {invoiceOf(s.id)}
        {s.id === "deposit" && x && !stage("deposit") && <p className="js-p">{J(project.invoice_no ? "js_proforma" : "js_no_plan", { no: project.invoice_no || "" })}</p>}
        {s.id === "deposit" && x?.stages?.length > 0 && <Link className="js-link" href={`/projects/${project.id}/billing`}>{J("js_all_pay")}</Link>}
        {s.id === "install" && <VisitLine projectId={project.id} lang={lang} data={x} onChanged={load} />}
        {parts[s.id] || null}
        {recorder(s)}
      </>
    );
  }

  const stepName = (id) => J("col_" + id);
  return (
    <section className="card js" id={won ? "workflow" : "job-steps"} aria-labelledby="js-h" aria-busy={busy}>
      <header className="js-head">
        <h3 id="js-h">{J("js_h")}</h3>
        <span className="js-n">{J("js_count", { d: j.done, t: j.total })}</span>
      </header>
      <ol className="js-list">
        {j.steps.map((s, i) => {
          const isOpen = open === s.id;
          // before the signature only the contract and the operator's papers can be worked on
          const can = won || s.id === "contract" || (s.id === "permit" && !!parts.permit);
          const cur = s.state === "current";
          const say = s.state === "done" ? (s.id === "contract" && !signedOn && !x?.signedDay ? J("js_signed") : s.at ? short(s.at) : J("js_done"))
            : cur ? J("js_who_" + j.who)
            : s.state === "missed" ? J(s.id === "deposit" ? "js_unpaid" : "js_missed") : "";
          return (
            <li key={s.id} id={"job-" + s.id} className={`js-step is-${s.state}${isOpen ? " is-open" : ""}${cur && j.stuck ? " is-stuck" : ""}`}>
              <button type="button" className="js-line" aria-expanded={can ? isOpen : undefined} aria-controls={can ? `js-b-${s.id}` : undefined} disabled={!can} onClick={() => toggle(s.id)}>
                <span className="js-dot" aria-hidden="true">{s.state === "done" ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
                <b>{stepName(s.id)}</b>
                <span className="js-say">{say}</span>
                {can && <ChevronDown className="js-chev" size={17} aria-hidden="true" />}
              </button>
              {cur && isOpen && j.days > 0 && (
                <p className={"js-wait" + (j.stuck ? " is-late" : "")}>{j.stuck && <Hourglass size={14} aria-hidden="true" />}{J(j.stuck ? "js_stuck" : "js_waiting", { n: j.stuck ? j.stuck.days : j.days, r: j.stuck?.rule })}</p>
              )}
              {can && isOpen && (
                <div className="js-body" id={`js-b-${s.id}`}>
                  {body(s)}
                  {msg?.step === s.id && <p className={"js-msg " + (msg.ok ? "ok" : "bad")} role="status">{msg.text}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {j.current === "done" && (
        <div className="js-end">
          <p><b>{J("js_end_h")}</b> {J("js_end_p")}</p>
          <div className="js-act">
            <Link className="btn amber" href="/service">{J("js_to_service")}</Link>
            {!reading && <button type="button" className="btn ghost" onClick={() => setReading(true)}>{wt("rd_h", lang)}</button>}
          </div>
        </div>
      )}
      {won && reading && <ReadingForm projectId={project.id} lang={lang} onClose={() => setReading(false)} onSaved={() => { setReading(false); setMsg({ step: "end", ok: true, text: wt("rd_saved", lang) }); router.refresh(); }} />}
      {msg?.step === "end" && <p className="js-msg ok" role="status">{msg.text}</p>}
    </section>
  );
}

