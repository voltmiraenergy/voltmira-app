"use client";
// components/side/Parts.jsx — what the open card of Contacte (app/(app)/leads/ContactPanel.jsx) and of Oferte (app/(app)/projects/
// OfferPanel.jsx) draw the same way: the place from above with the words that say how sure it is, a day to choose, the sentence
// with its bold words, and the line that says what was recorded. How the page behaves is in page.js.
import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, House, X } from "lucide-react";
import { lct } from "../../lib/contactText.js";
import { addDays } from "../../lib/leadCallback.js";
import { dt } from "../../lib/dashText.js";
import { plt } from "../../lib/plantText.js";
import HouseView from "./HouseView.jsx";

export const Viber = ({ size = 17 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2.5c-5 0-8.5 2.9-8.5 7.6 0 2.6 1 4.6 2.8 5.9v4.5l3.2-2.4c.8.2 1.6.2 2.5.2 5 0 8.5-2.9 8.5-8.2s-3.5-7.6-8.5-7.6Z" /><path d="M13 6.5a3.5 3.5 0 0 1 3.5 3.5M13 9a1 1 0 0 1 1 1" /></svg>
);

/** The short pieces Romanian ties with a hyphen ("i-a", "I-ai") never break at it. */
const tied = (s) => s.split(/(\S+-\S+)/).map((x, i) => (i % 2 && x.length < 11 ? <span key={i} className="ct-tie">{x}</span> : x));
/** A sentence of lib/contactText.js or lib/offersText.js, its **words** in bold. */
export const rich = (s) => s.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <Fragment key={i}>{tied(part)}</Fragment>));

/**
 * The place from above, or a plain pattern, and always the words that say how sure it is.
 * @param {{ c: { place: object|null, where: string, fix: { label: string, href?: string }|null, roof?: object|null }, found: object|null, lang: string, z?: number, onAddress?: () => void }} p
 *   found: the place the map service has just answered with (page.js usePlaces); onAddress: for a `fix` that is not a link
 */
export function Picture({ c, found, lang, z, onAddress }) {
  const spot = found || c.place, words = found ? (found.how === "pin" ? "" : lct("pic_street", lang)) : c.where;
  const fix = c.fix && found ? { ...c.fix, label: dt("mp_mark", lang) } : c.fix;
  return (
    <div className={"ct-pic" + (spot ? "" : " none")}>
      <div className="ct-cut">{spot ? <div className="ct-sat"><HouseView key={spot.how + spot.at + (z || "")} at={spot.at} how={spot.how} roof={c.roof} z={z} /></div> : <House size={52} strokeWidth={1.3} aria-hidden="true" />}</div>
      {words ? (
        <p className="ct-where"><span>{words}</span>
          {fix ? (fix.href ? <Link href={fix.href}>{fix.label}</Link> : <button type="button" onClick={onAddress}>{fix.label}</button>) : null}
        </p>
      ) : null}
      {spot ? <small>{plt("ly_attr", lang)}</small> : null}
    </div>
  );
}

/** Three times to press, and one of their own. `time`: an hour as well as a day; `clear`: [label, onPress] for a last button. */
export function Pick({ title, slots, time = false, todayKey, lang, busy, onPick, note = "", clear = null }) {
  const [own, setOwn] = useState(null), W = (key) => lct(key, lang), input = useRef(null);
  useEffect(() => { if (own === "") input.current?.focus(); }, [own]);
  const at = own ? (time ? new Date(own) : null) : null;
  const good = own && (time ? !Number.isNaN(at.getTime()) && at.getTime() > Date.now() : own > todayKey);
  return (
    <div className="ct-pick">
      <p id="ct-pick">{title}</p>
      <div role="group" aria-labelledby="ct-pick">
        {slots.map(([v, label]) => <button key={v} type="button" className="dx-btn" disabled={busy} onClick={() => onPick(v)}>{label}</button>)}
        {own === null ? <button type="button" className="dx-btn" onClick={() => setOwn("")}><CalendarDays size={16} aria-hidden="true" />{W("p_other")}</button> : null}
        {clear ? <button type="button" className="dx-btn" disabled={busy} onClick={clear[1]}>{clear[0]}</button> : null}
      </div>
      {own !== null ? (
        <form className="ct-own" onSubmit={(e) => { e.preventDefault(); if (good) onPick(time ? at.toISOString() : own); }}>
          <input ref={input} id="ct-own" type={time ? "datetime-local" : "date"} step={time ? 900 : undefined} value={own} min={time ? undefined : addDays(todayKey, 1)} aria-label={W(time ? "p_other_at" : "p_other")} onChange={(e) => setOwn(e.target.value)} />
          <button type="submit" className="dx-btn primary" disabled={busy || !good}>{W("p_save")}</button>
        </form>
      ) : null}
      {note ? <small>{note}</small> : null}
    </div>
  );
}

/** What was recorded, with the way to put it back, or a cross. */
export function Said({ said, lang, onClose }) {
  return (
    <div className={"ct-said" + (said ? " on" : "") + (said?.bad ? " bad" : "")} role="status">
      {said ? <><span>{said.text}</span>{said.undo ? <button type="button" onClick={said.undo}>{lct("undo", lang)}</button> : <button type="button" className="x" aria-label={lct("b_close", lang)} onClick={onClose}><X size={16} aria-hidden="true" /></button>}</> : null}
    </div>
  );
}
