"use client";
// app/(app)/projects/[id]/steps/IntroCard.jsx: a few lines from the installer to this client, at the top of the offer in place of the
// standard sentence (projects.offer_intro; 2026-12-28 it could be written only on the preview's page). It saves itself like every
// other field, and the client's phone beside the steps then shows it. It reaches the client when the offer is sent or updated.
import { useEffect, useRef, useState } from "react";
import { saveOfferIntro } from "../../../../../lib/offerPreviewActions.js";
import { INTRO_MAX } from "../../../../../lib/offerIntro.js";
import { ovt } from "../../../../../lib/offerVersionText.js";
import { st } from "./text.js";

const PAUSE_MS = 1000;

/** @param {{ id: string, saved: string|null|undefined, signed: boolean, lang: string, onSaved: () => void }} p  saved: undefined while the database has no place for it */
export default function IntroCard({ id, saved, signed, lang, onSaved }) {
  const [text, setText] = useState(saved || ""), [state, setState] = useState("");
  const kept = useRef(saved || ""), wait = useRef(0), now = useRef(saved || "");
  const off = saved === undefined || signed;
  async function keep() {
    clearTimeout(wait.current);
    const v = now.current;
    if (v === kept.current) return;
    setState("saving");
    const r = await saveOfferIntro(id, v).catch(() => null);
    if (r?.ok) { kept.current = v; onSaved(); }
    if (now.current === v) setState(r?.ok ? "saved" : r?.error === "needs_db" ? "db" : "err");
  }
  useEffect(() => () => clearTimeout(wait.current), []);
  const note = saved === undefined || state === "db" ? ovt("intro_needs_db", lang) : signed ? ovt("intro_signed", lang)
    : state === "saving" ? ovt("intro_saving", lang) : state === "saved" ? ovt("intro_saved", lang) : state === "err" ? ovt("intro_err", lang) : ovt("intro_left", lang, { n: INTRO_MAX - text.length });
  return (
    <section className="card" id="offer-intro">
      <h3><label htmlFor="qIntro">{st("intro_h", lang)}</label></h3>
      <textarea id="qIntro" className="input" rows={3} maxLength={INTRO_MAX} disabled={off} value={text} placeholder={off ? "" : ovt("intro_ph", lang)} aria-describedby="qIntro-n"
        onChange={(e) => { now.current = e.target.value; setText(e.target.value); setState(""); clearTimeout(wait.current); wait.current = setTimeout(keep, PAUSE_MS); }} onBlur={keep} />
      <p className={"qs-hint" + (state === "err" ? " bad" : "")} id="qIntro-n" role="status">{note}</p>
    </section>
  );
}
