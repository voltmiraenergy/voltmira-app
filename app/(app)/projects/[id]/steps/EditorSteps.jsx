"use client";
// app/(app)/projects/[id]/steps/EditorSteps.jsx: the offer editor's five steps (Batch 14, 2026-12-07), in the order European
// installers' tools run a quote (consumption, roof and design, components, price, offer): 1 Client and home, 2 Consumption,
// 3 System, 4 Price, 5 Offer. They are tabs, visited in any order, not a checkout. A step whose essentials are filled shows its
// number on green (no tick). The open step is kept in the address (#sistem), so a refresh or coming back from the preview opens
// the same one; a link to something inside a step (#workflow, #bom, the dashboard's links) opens that step. Every step's panel
// stays on the page, hidden when not open, so nothing reloads and no typing is lost on a switch.
import { useCallback, useEffect, useState } from "react";
import { st } from "./text.js";

export const STEPS = [
  { id: "client", label: "step_client" },
  { id: "consum", label: "step_cons" },
  { id: "sistem", label: "step_sys" },
  { id: "pret", label: "step_price" },
  { id: "oferta", label: "step_offer" },
];
export const panelId = (id) => "qs-" + id;

/** The open step, kept in the address; links into a step open it. */
export function useEditorStep(initial = "client") {
  const [step, setStep] = useState(initial);
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent((location.hash || "").slice(1));
      if (!h) return;
      if (STEPS.some((s) => s.id === h)) { setStep(h); return; }
      try {
        const el = document.getElementById(h);
        const pane = el?.closest("[data-step]");
        if (pane) {
          setStep(pane.getAttribute("data-step"));
          // the step was hidden when the browser looked for the element: scroll once it shows
          requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
        }
      } catch { /* not an id */ }
    };
    const t = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", read); };
  }, []);
  const go = useCallback((id, { scroll = true } = {}) => {
    setStep(id);
    try { history.replaceState(history.state, "", "#" + id); } catch { /* the step still opens */ }
    if (scroll) {
      const bar = document.getElementById("qb-steps");
      if (bar && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: "start" });
    }
  }, []);
  return [step, go];
}

export default function EditorSteps({ step, onStep, done = {}, check = {}, lang }) {
  const onKey = (e) => {
    const i = STEPS.findIndex((s) => s.id === step);
    let n = -1;
    if (e.key === "ArrowRight") n = (i + 1) % STEPS.length;
    else if (e.key === "ArrowLeft") n = (i - 1 + STEPS.length) % STEPS.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = STEPS.length - 1;
    if (n < 0) return;
    e.preventDefault();
    onStep(STEPS[n].id, { scroll: false });
    document.getElementById("qs-tab-" + STEPS[n].id)?.focus();
  };
  return (
    <nav className="qs-bar" id="qb-steps" aria-label={st("steps_label", lang)}>
      <div role="tablist" aria-label={st("steps_label", lang)} onKeyDown={onKey}>
        {STEPS.map((s, i) => {
          const on = s.id === step;
          return (
            <button key={s.id} type="button" role="tab" id={"qs-tab-" + s.id} aria-selected={on} aria-controls={panelId(s.id)}
              tabIndex={on ? 0 : -1} title={!done[s.id] && check[s.id] ? st("step_check", lang) : undefined} className={"qs-tab" + (done[s.id] ? " is-done" : check[s.id] ? " is-check" : "")} onClick={() => onStep(s.id, { scroll: false })}>
              <span className="qs-n" aria-hidden="true">{i + 1}</span>
              <span className="qs-l">{st(s.label, lang)}</span>
              {done[s.id] && <span className="sr">, {st("step_done", lang)}</span>}
              {!done[s.id] && check[s.id] && <span className="sr">, {st("step_check", lang)}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** The step's own panel: one of five, hidden while another is open. */
export function StepPane({ id, step, children }) {
  return (
    <section className="qs-pane" id={panelId(id)} data-step={id} role="tabpanel" aria-labelledby={"qs-tab-" + id} hidden={step !== id}>
      {children}
    </section>
  );
}

/** "Back: Consumption" and "Continue: System" at the foot of a step. */
export function StepFoot({ id, onStep, lang, children }) {
  const i = STEPS.findIndex((s) => s.id === id);
  const prev = STEPS[i - 1], next = STEPS[i + 1];
  return (
    <div className="qs-foot">
      {prev ? <button type="button" className="btn ghost" onClick={() => onStep(prev.id)}>{st("back", lang, { s: st(prev.label, lang) })}</button> : <span />}
      <span className="qs-foot-r">
        {children}
        {next && <button type="button" className="btn qs-next" onClick={() => onStep(next.id)}>{st("next", lang, { s: st(next.label, lang) })}</button>}
      </span>
    </div>
  );
}
