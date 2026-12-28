"use client";
// components/side/page.js — how a page of cards with one of them open at its side behaves (Contacte and Oferte): who is open, the way
// back, where the house is when only the address is known, and the line that says what was recorded. The parts it draws are
// in Parts.jsx, the styles in app/(app)/leads/contacts.css.
//
// The open card is in the page's address, after the # (/leads#<id>, /projects#<id>). It is one step of the browser's history: Back
// closes it, and moving on to the next one stays on the same step. After the # and not in ?…, because a page refreshed at a
// ?… the router was not asked to open keeps Back waiting for ever (Next 16.3).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { askedBefore, rememberAsked } from "../../app/(app)/dashboard/map/asked.js";

const PHONE = "(max-width: 1023px)";      // contacts.css: up to here the open card fills the screen
const SAID_MS = 9000, SLIDE_MS = 420;
const noServer = () => false;
const watchPhone = (tell) => { const m = window.matchMedia(PHONE); m.addEventListener("change", tell); return () => m.removeEventListener("change", tell); };
export const isPhone = () => window.matchMedia(PHONE).matches;
export const usePhone = () => useSyncExternalStore(watchPhone, isPhone, noServer);

/* ---------------------------------------------------------------- who is open, and the way back */
export const inAddress = () => { try { return decodeURIComponent(window.location.hash.slice(1)); } catch { return ""; } };
export const idOf = (hash) => hash.split(":")[0] || null;
/** What was kept with this step of the history, for whoever comes back to it: { id, from, … what the page asked to keep }. */
export const kept = () => window.history.state?.vmOpen || null;
const CLOSED = { id: null, from: false };

/**
 * The open card: { at: { id, from }, open(id), close() }. `from`: opened from the list, so closing it is the browser's own step back.
 * @param {{ base: () => string, keep: Record<string, string|boolean>, onHash?: (hash: string) => void }} o
 *   base: the page's address before the #; keep: what is typed and pressed above the list, given back by kept();
 *   onHash: told of the address a link or the page itself opened with (Contacte reads "#<id>:address")
 */
export function useOpened({ base, keep, onHash }) {
  const [at, setAt] = useState(CLOSED);
  const now = useRef(at), left = useRef(false), heard = useRef(onHash), home = useRef(base);
  useEffect(() => { heard.current = onHash; home.current = base; });
  const show = useCallback((next) => { now.current = next; setAt(next); }, []);
  const write = useCallback((how, next) => {
    // what the router keeps on the same step stays: without it Back would load the whole page again
    window.history[how]({ ...(how === "replaceState" ? window.history.state : null), vmOpen: next }, "", home.current() + (next.id ? "#" + next.id : ""));
    show(next);
  }, [show]);

  // before the page is painted, so that whoever comes back from an offer finds the same card open
  useLayoutEffect(() => {
    const hash = inAddress(), id = idOf(hash);
    if (!id) return;
    show({ id, from: kept()?.id === id && !!kept().from });
    heard.current?.(hash);
  }, [show]);
  useEffect(() => {
    const path = window.location.pathname;
    const step = () => {
      if (window.location.pathname !== path) { left.current = true; return; }   // the next page is loading, this one is still here
      const hash = inAddress(), id = idOf(hash), note = kept();
      left.current = false;
      if (!note && id) { write("replaceState", { id, from: false }); heard.current?.(hash); return; }   // a link pasted into this tab, or a search result
      show({ id, from: !!id && !!note?.from });
    };
    window.addEventListener("popstate", step);
    return () => window.removeEventListener("popstate", step);
  }, [show, write]);
  // a refresh of the page's data wipes the note: it is written again, with what the page keeps
  useEffect(() => {
    if (left.current || now.current.id !== idOf(inAddress())) return;
    const was = kept(), x = now.current;
    if (!was || was.id !== x.id || Object.keys(keep).some((k) => was[k] !== keep[k])) window.history.replaceState({ ...window.history.state, vmOpen: { ...x, ...keep } }, "");
  });
  return useMemo(() => ({
    at,
    open: (id) => { if (now.current.id !== id) write(now.current.id ? "replaceState" : "pushState", { id, from: now.current.id ? now.current.from : true }); },
    close: () => { if (!now.current.id) return; if (now.current.from) { show(CLOSED); window.history.back(); } else write("replaceState", CLOSED); },
  }), [at, show, write]);
}

/** Where a card's house is, asked of the map service once it is open and only its town is known. `c.ask`: { key, mark }. */
export function usePlaces(c) {
  const [found, setFound] = useState({});
  const mark = c?.ask?.mark, key = c?.ask?.key;
  useEffect(() => {
    if (!mark || askedBefore()[mark]) return;
    let over = false;
    const wait = setTimeout(async () => {
      const res = await fetch("/api/client-map", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ keys: [key] }) }).catch(() => null);
      if (!res?.ok) return;
      rememberAsked([mark]);
      const [p] = (await res.json().catch(() => ({}))).places || [];
      if (p && !over) setFound((f) => ({ ...f, [mark]: p }));
    }, 500);
    return () => { over = true; clearTimeout(wait); };
  }, [mark, key]);
  return mark ? found[mark] || null : null;
}

/** What the panel shows: the open card, and for a moment after it was closed the last one, so that it slides out with it. */
export function useOnPanel(now) {
  const [last, setLast] = useState(null);
  useEffect(() => { if (now) { setLast(now); return; } const id = setTimeout(() => setLast(null), SLIDE_MS); return () => clearTimeout(id); }, [now]);
  return now || last;
}

/** The line at the bottom: [said, say]; say({ text, undo?, bad? }) shows it for a few seconds, say(null) takes it away. */
export function useSaid() {
  const [said, setSaid] = useState(null), timer = useRef(0);
  const say = useCallback((x) => { clearTimeout(timer.current); setSaid(x); if (x) timer.current = setTimeout(() => setSaid(null), SAID_MS); }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [said, say];
}

/** Does it once the page has been drawn: a press may have just changed what is on it. */
export const drawn = (does) => requestAnimationFrame(() => requestAnimationFrame(does));

/**
 * The cards make room for the panel, so the pressed one may move: it is kept on the screen; the way out gives the focus back.
 * @param {React.RefObject<HTMLElement>} root  @param {string|null} id  the open card's  @param {(sel: string) => void} focus
 */
export function useNear(root, id, focus) {
  const before = useRef(null);
  useEffect(() => {
    const was = before.current;
    before.current = id;
    if (was === id) return;
    if (!isPhone()) root.current?.querySelector(`.cc[data-id="${id || was}"]`)?.scrollIntoView({ block: "nearest" });
    if (id) focus(".ct h2"); else if (was) focus(`.cc[data-id="${was}"] h3 button`);
  }, [root, id, focus]);
}
