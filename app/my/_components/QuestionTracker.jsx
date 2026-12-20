"use client";
// app/my/_components/QuestionTracker.jsx: 5d. The questions a saved check left for the installer, in the check's own order and words, each
// marked as asked, answered or settled, with the installer's answer kept as a note beside it. The check itself never changes: a new offer
// or corrected figures are checked again and saved as a new check, which the page then compares with this one.
import { useState } from "react";
import { questionTally } from "../../../lib/my/home.js";
import useHydrated from "./useHydrated.js";
import { fill, useHomeCall } from "./homeCommon.js";

const STATES = ["open", "asked", "answered", "settled"];

function Question({ c, q, analysisId, ready }) {
  const { busy, msg, run } = useHomeCall(c);
  const [answer, setAnswer] = useState(q.answer || "");
  const status = q.status || "open";
  const set = (next) => run("POST", `/api/my/analyses/${analysisId}/questions`, { code: q.code, status: next === "open" ? null : next, answer: next === "open" ? undefined : answer.trim() }, c.saved_ok);
  const name = `iq-${q.code}`;
  return (
    <li className={`iq-q is-${status}`}>
      <div className="iq-top">
        {q.first ? <span className="chip chip-amber">{c.iq_first}</span> : null}
        <p className="iq-text">{q.text}</p>
      </div>
      <fieldset className="iq-states" disabled={!ready || busy}>
        <legend className="sr">{c.iq_status}</legend>
        {STATES.map((s) => (
          <label key={s} className={`iq-st${status === s ? " on" : ""}`}>
            <input type="radio" name={name} value={s} checked={status === s} onChange={() => set(s)} />
            <span>{c["iq_" + s]}</span>
          </label>
        ))}
      </fieldset>
      {status === "answered" || status === "settled" || q.answer ? (
        <form className="iq-ans" onSubmit={(e) => { e.preventDefault(); set(status === "open" ? "answered" : status); }}>
          <label className="field">
            <span>{c.iq_answer}</span>
            <textarea className="inp home-ta" id={`${name}-a`} maxLength={1000} rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </label>
          <div className="form-bar">
            <button className="btn btn-green btn-sm" type="submit" disabled={!ready || busy || answer.trim() === (q.answer || "")}>{busy ? c.working : c.iq_answer_save}</button>
          </div>
        </form>
      ) : null}
      <p className={`msg${msg.ok ? " msg-ok" : ""}`} role="status">{msg.text}</p>
    </li>
  );
}

export default function QuestionTracker({ copy: c, analysisId, questions }) {
  const ready = useHydrated();
  const [copied, setCopied] = useState("");
  const tally = questionTally(questions);
  const open = questions.filter((q) => !q.status);

  async function copyOpen() {
    const text = open.map((q, i) => `${i + 1}. ${q.text}`).join("\n");
    try { await navigator.clipboard.writeText(text); setCopied(c.iq_copied); } catch { setCopied(c.iq_copy_fail); }
  }

  return (
    <section className="card stack home-sec no-print" aria-labelledby="iq-h">
      <h2 className="h3" id="iq-h">{c.iq_h}</h2>
      {questions.length ? (
        <>
          <p className="muted home-lead">{c.iq_lead}</p>
          <p className="home-sum">{fill(c.iq_tally, tally)}</p>
          <ol className="iq-list">
            {questions.map((q) => <Question key={q.code} c={c} q={q} analysisId={analysisId} ready={ready} />)}
          </ol>
          {open.length ? (
            <div className="row">
              <button type="button" className="btn btn-ghost" disabled={!ready} onClick={copyOpen}>{c.iq_copy}</button>
              <p className="msg msg-ok" role="status">{copied}</p>
            </div>
          ) : null}
        </>
      ) : <p className="muted">{c.iq_none}</p>}
    </section>
  );
}
