"use client";
// app/(app)/dashboard/OnboardingChecklist.jsx: a new account's four first things: the company, the price per kW, a first
// offer, send it (2026-12-26). Empty cards were all a new account saw, and most never came back after the first day.
// Each step is worked out on the server from what is saved; the next one has the button. It leaves when all four are
// done, or when it is hidden. That is remembered in a cookie, so the server (page.jsx) knows it before it draws: the card
// is on the page from the first moment or not at all, and never pushes the page down after it has opened (2026-12-28).
// While there is no contact and no offer the card is all the page has: `canHide` is off, and it stays.
import { useState, useLayoutEffect } from "react";
import Link from "next/link";
import { nt } from "../../../lib/newOfferText.js";
import { openNewOffer } from "../../../components/NewOfferHost.jsx";
import { whole } from "./whole.jsx";

const KEY = "vm_onboard_done";   // page.jsx reads it, app/(legal)/cookies/page.jsx lists it
const putAway = () => document.cookie.split("; ").includes(KEY + "=1");
const remember = () => { document.cookie = `${KEY}=1; path=/dashboard; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`; };

/** @param {{ steps: {key: "company"|"price"|"offer"|"send", done: boolean, href?: string}[], canHide: boolean, lang: string }} p */
export default function OnboardingChecklist({ steps, canHide, lang }) {
  const N = (k) => nt(k, lang);
  const [hidden, setHidden] = useState(false);
  // Back can bring the page as it was before the card was hidden. Before 2026-12-28 only the browser's storage knew: moved once.
  useLayoutEffect(() => {
    try { if (localStorage.getItem(KEY) === "1") { remember(); localStorage.removeItem(KEY); } } catch { /* storage blocked */ }
    if (putAway()) setHidden(true);
  }, []);
  if ((hidden && canHide) || steps.every((s) => s.done)) return null;
  const next = steps.find((s) => !s.done).key;
  const hide = () => { remember(); setHidden(true); };
  const GO = { company: "ob_go", price: "ob_set", offer: "ob_new", send: "ob_open" };

  return (
    <section className="dx-card ob" aria-labelledby="ob-h">
      <header className="dx-card-head">
        <div><h2 id="ob-h">{N("ob_h")}</h2><p>{N("ob_p")}</p></div>
        {canHide && <button type="button" className="dx-btn" onClick={hide}>{N("ob_hide")}</button>}
      </header>
      <ol className="ob-list">
        {steps.map((s, i) => (
          <li key={s.key} className={s.done ? "is-done" : s.key === next ? "is-next" : ""} aria-current={s.key === next ? "step" : undefined}>
            <span className="ob-n" aria-hidden="true">{i + 1}</span>
            <span className="ob-tx"><b>{N("ob_" + s.key)}</b><small>{whole(N(`ob_${s.key}_s`))}</small></span>
            {s.done ? <span className="ob-ok">{N("ob_done")}</span>
              : s.key === "offer" ? <button type="button" className={"dx-btn" + (s.key === next ? " primary" : "")} onClick={openNewOffer}>{N(GO[s.key])}</button>
                : s.href ? <Link className={"dx-btn" + (s.key === next ? " primary" : "")} href={s.href}>{N(GO[s.key])}</Link> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
