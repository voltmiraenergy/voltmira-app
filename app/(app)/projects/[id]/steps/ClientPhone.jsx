"use client";
// app/(app)/projects/[id]/steps/ClientPhone.jsx: the offer as the client will read it, on a phone beside the steps (2026-12-28, the
// drawing the user picked). It is the client's real page (app/offer-preview/[id], ?phone=1), asked for again after every save, so it
// cannot differ from what is sent. What changed lights up for a moment. Pressing any part opens the step and the field it comes from
// (lib/offerParts.js); opening a step rolls the phone to its part. Looking at it sends and records nothing.
// On a small screen it opens over the whole screen, from "See as the client" at the bottom.
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { partOf, STEP_VIEW } from "../../../../../lib/offerParts.js";
import { morph, readOffer } from "./phonePage.js";
import { STEPS } from "./EditorSteps.jsx";
import { st } from "./text.js";

const PHONE_W = 360;       // the width the page is laid out at; the frame shows it at the size it has
const REST_MS = 350;       // one question for several quick saves
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * @param {{ id: string, lang: string, step: string, tick: number, live: boolean, empty: boolean, open: boolean, children: any,
 *   onPart: (step: string, field: string) => void, onChoose: () => void, onClose: () => void, words: { again: string, close: string } }} p
 *   tick: grows with every save; live: the phone is on the screen; empty: no system chosen yet; children: the sentence above it
 */
export default function ClientPhone({ id, lang, step, tick, live, empty, open, children, onPart, onChoose, onClose, words }) {
  const [doc, setDoc] = useState(""), [failed, setFailed] = useState(false), [again, setAgain] = useState(0), [size, setSize] = useState(null);
  const frame = useRef(null), screen = useRef(null), next = useRef(null), ready = useRef(false), shown = useRef(null), byPress = useRef(false), hear = useRef(onPart), close = useRef(onClose), at = useRef(step);
  useEffect(() => { hear.current = onPart; close.current = onClose; at.current = step; });

  /* ---- the page itself, asked for when it is seen and after every save */
  useEffect(() => {
    if (!live || empty) return undefined;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const res = await fetch(`/offer-preview/${id}?phone=1`, { cache: "no-store", signal: stop.signal });
        // signed out meanwhile: the answer is the sign-in page
        const got = res.ok && !(res.redirected && !res.url.includes("/offer-preview/")) ? readOffer(await res.text()) : null;
        if (stop.signal.aborted) return;
        if (!got) { setFailed(true); return; }
        setFailed(false);
        const main = ready.current && frame.current?.contentDocument?.querySelector("main.pp");
        if (!main) { next.current = got.main; setDoc((d) => d || got.doc); return; }
        const changed = morph(main, got.main);
        light(changed);
        // what changed is brought into sight, unless some of it already is
        const win = frame.current.contentWindow, box = [...changed].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0);
        if (box.length && !box.some((r) => r.bottom > 60 && r.top < win.innerHeight - 20)) win.scrollTo({ top: Math.max(0, box[0].top + win.scrollY - win.innerHeight / 3), behavior: calm() ? "auto" : "smooth" });
      } catch { if (!stop.signal.aborted) setFailed(true); }
    }, ready.current ? REST_MS : 0);
    return () => { stop.abort(); clearTimeout(wait); };
  }, [id, tick, live, empty, again]);

  // back from the preview's tab, where the introduction may have been written: the page is read again
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible" && ready.current) setAgain((n) => n + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  /* ---- the size it is shown at */
  useEffect(() => {
    const el = screen.current, look = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const scale = size?.w ? Math.min(1, size.w / PHONE_W) : 1;

  /* ---- the open step's part */
  const roll = useCallback((soft) => {
    const win = frame.current?.contentWindow, page = frame.current?.contentDocument;
    if (!ready.current || !page) return;
    const el = STEP_VIEW[at.current].map((s) => page.querySelector(s)).find(Boolean), nav = page.querySelector(".po-nav")?.offsetHeight || 0;
    win.scrollTo({ top: el ? Math.max(0, el.getBoundingClientRect().top + win.scrollY - nav - 18) : 0, behavior: soft && !calm() ? "smooth" : "auto" });
  }, []);
  useEffect(() => {
    if (shown.current === step) return;
    const first = shown.current === null;
    shown.current = step;
    // a part that was just pressed is already in sight
    if (byPress.current) { byPress.current = false; return; }
    if (!first) roll(true);
  }, [step, roll]);

  /* ---- what a press on it does */
  const onLoad = useCallback(() => {
    const page = frame.current?.contentDocument, win = frame.current?.contentWindow, main = page?.querySelector("main.pp");
    if (!main) return;
    ready.current = true;
    if (next.current) morph(main, next.current);
    next.current = null;
    let hot = null;
    const point = (el) => {
      const part = partOf(el);
      if (hot === (part?.el || null)) return;
      if (hot) { hot.classList.remove("ed-hot"); hot.removeAttribute("title"); }
      hot = part?.el || null;
      if (hot) { hot.classList.add("ed-hot"); hot.setAttribute("title", st("ph_go", lang, { s: st(STEPS.find((s) => s.id === part.step).label, lang) })); }
    };
    page.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") point(e.target); });
    page.documentElement.addEventListener("pointerleave", () => point(null));
    page.addEventListener("click", (e) => {
      const el = e.target?.closest ? e.target : e.target?.parentElement;
      if (el?.closest("summary")) return;                 // a table of the offer opens and closes, as it does for the client
      e.preventDefault();
      const to = el?.closest('.po-nav a[href^="#"]');     // the offer's own contents move within it
      if (to) { page.getElementById(to.getAttribute("href").slice(1))?.scrollIntoView({ block: "start", behavior: calm() ? "auto" : "smooth" }); return; }
      const part = partOf(el);
      if (!part) return;
      point(null);
      byPress.current = part.step !== at.current;
      hear.current(part.step, part.field);
    });
    page.addEventListener("submit", (e) => e.preventDefault());
    page.addEventListener("keydown", (e) => { if (e.key === "Escape") close.current(); });
    win.scrollTo(0, 0);
    roll(false);
  }, [lang, roll]);

  const state = empty ? "none" : failed && !doc ? "fail" : !doc ? "wait" : "";
  return (
    <aside className="eb-side" aria-label={st("ph_label", lang)} {...(open ? { role: "dialog", "aria-modal": true } : {})}>
      {open && <div className="eb-close"><button type="button" className="eb-b" id="eb-shut" onClick={onClose}><ChevronLeft size={20} aria-hidden="true" />{words.close}</button></div>}
      <div className="eb-says" role="status">{children}
        {failed && doc && !empty ? <span className="eb-old">{st("ph_fail", lang)} <button type="button" className="ct-link" onClick={() => setAgain((n) => n + 1)}>{words.again}</button></span> : null}
      </div>
      <div className="eb-phone">
        <div className="eb-screen" ref={screen} data-state={state || "on"}>
          {doc && !empty ? (
            <iframe ref={frame} title={st("ph_label", lang)} srcDoc={doc} onLoad={onLoad}
              style={{ width: scale < 1 ? PHONE_W : "100%", height: size ? size.h / scale : "100%", transform: scale < 1 ? `scale(${scale})` : undefined }} />
          ) : (
            <div className="eb-blank">
              <p>{st(state === "none" ? "sum_empty_p" : state === "fail" ? "ph_fail" : "ph_wait", lang)}</p>
              {state === "none" ? <button type="button" className="dx-btn" onClick={onChoose}>{st("sum_choose", lang)}</button>
                : state === "fail" ? <button type="button" className="dx-btn" onClick={() => setAgain((n) => n + 1)}>{words.again}</button> : null}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

/** What is new lights up for a moment. */
function light(changed) {
  for (const el of changed) {
    if (typeof el.className !== "string") continue;       // a drawing's own words
    el.classList.remove("ed-new");
    void el.offsetWidth;
    el.classList.add("ed-new");
    setTimeout(() => el.classList.remove("ed-new"), 1700);
  }
}
