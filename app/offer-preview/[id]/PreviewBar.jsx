"use client";
// app/offer-preview/[id]/PreviewBar.jsx: the installer's bar above a previewed offer. What is shown (the draft that
// would be sent now, or which version), the PDF of exactly that, the versions to switch between, and, on the draft,
// the installer's own introduction (saved on the quote; it reaches the client only when the offer is sent or updated).
// Styles: ./preview.css. Words: lib/offerVersionText.js.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ovt } from "../../../lib/offerVersionText.js";
import { saveOfferIntro } from "../../../lib/offerPreviewActions.js";

export default function PreviewBar({ lang, projectId, what, draft, pdfHref, versions = [], historyMissing = false, intro = null }) {
  const router = useRouter();
  const [text, setText] = useState(intro?.saved || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const left = intro ? intro.max - text.length : 0;
  const changed = intro && text.trim() !== String(intro.saved || "").trim();

  async function save() {
    setBusy(true); setMsg(null);
    const r = await saveOfferIntro(projectId, text).catch(() => ({ ok: false, error: "save_failed" }));
    setBusy(false);
    if (r.ok) { setText(r.intro || ""); setMsg({ ok: true, text: ovt("intro_saved", lang) }); router.refresh(); }
    else setMsg({ ok: false, text: ovt(r.error === "needs_db" ? "intro_needs_db" : "intro_err", lang) });
  }

  return (
    <section className="ovp" aria-label={ovt("prev_h", lang)}>
      <div className="ovp-in">
        <div className="ovp-top">
          <a className="ovp-back" href={`/projects/${projectId}`}>{ovt("prev_back", lang)}</a>
          <a className="ovp-pdf" href={pdfHref} target="_blank" rel="noopener noreferrer" title={draft ? ovt("prev_pdf_t", lang) : undefined}>{ovt("prev_pdf", lang)}</a>
        </div>
        <p className="ovp-what"><b>{ovt("prev_h", lang)}.</b> {what}</p>
        {versions.length > 1 && (
          <nav className="ovp-vers" aria-label={ovt("prev_versions", lang)}>
            <span className="ovp-k">{ovt("prev_versions", lang)}</span>
            <ul>
              {versions.map((v) => (
                <li key={v.key}>
                  <a href={v.href} aria-current={v.on ? "page" : undefined} className={v.on ? "is-on" : ""}>
                    {v.label}{v.note ? <small>{v.note}</small> : null}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {historyMissing && <p className="ovp-warn" role="note">{ovt("err_needs_db", lang)}</p>}
        {intro && (
          <div className="ovp-intro">
            <label htmlFor="ovp-intro-t" className="ovp-k">{ovt("intro_h", lang)}</label>
            <p className="ovp-sub" id="ovp-intro-d">{intro.db ? ovt("intro_p", lang) : ovt("intro_needs_db", lang)}</p>
            <textarea id="ovp-intro-t" aria-describedby="ovp-intro-d" rows={3} maxLength={intro.max} disabled={!intro.db || busy}
              value={text} onChange={(e) => { setText(e.target.value); setMsg(null); }} placeholder={ovt("intro_ph", lang)} />
            <div className="ovp-intro-row">
              <span className={"ovp-left" + (left < 40 ? " is-low" : "")}>{ovt("intro_left", lang, { n: Math.max(0, left) })}</span>
              <button type="button" className="ovp-save" disabled={!intro.db || busy || !changed} onClick={save}>
                {busy ? ovt("intro_saving", lang) : ovt("intro_save", lang)}
              </button>
            </div>
            {msg && <p className={"ovp-msg" + (msg.ok ? " ok" : " bad")} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
          </div>
        )}
        <p className="ovp-note">{ovt("prev_nothing", lang)}</p>
      </div>
    </section>
  );
}
