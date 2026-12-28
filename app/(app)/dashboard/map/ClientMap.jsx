"use client";
// app/(app)/dashboard/map/ClientMap.jsx — the client map's page: the satellite map (mapView.js), the list of clients over it
// at the left, three figures and two buttons at the top right, and the open client's card (ClientCard.jsx). On a phone the
// map stands on top, the list scrolls under it and the card slides up as a sheet.
//
// The list and the map always show the same people: everyone, those who wait for the installer, or the visits to come by day.
// A town pressed on the map narrows the list to it. The open client is in the page's address (#c=), and every step in (a
// town, a client) is one step of the browser's Back, so Back on a phone closes the card and never leaves the page by surprise.
// "Leave for tomorrow" is the same note as the dashboard's tick (../dayTicks.js).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePlus2, Minus, Plus, UserPlus } from "lucide-react";
import "leaflet/dist/leaflet.css";
import NewQuoteOffline from "../../../../components/NewQuoteOffline.jsx";
import { initials } from "../../../../lib/Avatar.jsx";
import { dt } from "../../../../lib/dashText.js";
import { SaidAloud, useActions } from "../actions.jsx";
import { useTicks } from "../dayTicks.js";
import ClientCard from "./ClientCard.jsx";
import { openMap } from "./mapView.js";
import { askedBefore, rememberAsked } from "./asked.js";

const TABS = ["all", "wait", "visits"];
const PHONE = "(max-width: 1023px)";   // map.css
const OFF_SHOW = 5;                    // clients without a place shown before "show more"

/* ---------------------------------------------------------------- the day, read again while the page is open */
const EVERY_MS = 60_000;   // as often as the dashboard (../AutoRefresh.jsx)
const OLD_MS = 15_000;     // a page put back from the browser's memory brings the day it was left with
/**
 * The newer of the day the page opened with and the day it has read since, and the way to read it now. The map asks for it
 * itself (app/api/client-map) and not through the router: while a `router.refresh()` is under way, nothing on the page is
 * drawn after a step in the history, so a client pressed at that moment would open only once the answer is in (Next 16.3).
 */
function useDay(first) {
  const router = useRouter();
  const [since, setSince] = useState(null);
  const read = useCallback(async () => {
    const res = await fetch("/api/client-map", { cache: "no-store" }).catch(() => null);
    if (res?.status === 401) { router.refresh(); return; }   // signed out meanwhile: the router leads to the sign-in page
    const next = res?.ok ? await res.json().catch(() => null) : null;
    // two can be under way at once: the later look at the day stands, whichever answer comes first
    if (next?.clients) setSince((was) => (was && was.now > next.now ? was : next));
  }, [router]);
  useEffect(() => {
    const look = () => { if (document.visibilityState === "visible") read(); };
    if (Date.now() - first.now > OLD_MS) look();
    const timer = setInterval(look, EVERY_MS);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [read, first.now]);
  return [since && since.now > first.now ? since : first, read];
}

/* ---------------------------------------------------------------- where the reader is, and the way back */
const HERE = { c: null, in: null, d: 0 };
/**
 * The client the address asks for. After the #, which the server never sees: a page refreshed at a ?c= the router was not asked
 * to open leaves an empty copy of the plain page in the router's memory, and Back to that one waits for ever (Next 16.3).
 */
const inAddress = () => new URLSearchParams(window.location.hash.slice(1)).get("c");
/**
 * The open client (`c`), the town the list is narrowed to (`in`) and how many steps in that is (`d`). The browser's history
 * holds the steps, each with its note, so the way back from an offer leads to the same client in the same town. A refresh of
 * the page's data wipes the note: it is written again, and the same steps are also kept here, by their depth. A step the page
 * takes back itself knows where it is going; one the browser takes is looked for beside where it was.
 */
function useTrail() {
  const [at, setAt] = useState(HERE);
  const now = useRef(at), trail = useRef([at]), aimed = useRef(null), out = useRef(false), left = useRef(false);
  const go = useCallback((next, how) => {
    trail.current = [...trail.current.slice(0, next.d), next];
    now.current = next;
    window.history[how]({ vmMap: next }, "", window.location.pathname + (next.c ? `#c=${encodeURIComponent(next.c)}` : ""));
    setAt(next);
  }, []);
  // before the page is painted, so that whoever comes back from an offer finds the client open
  useLayoutEffect(() => {
    const own = inAddress(), note = window.history.state?.vmMap;
    const first = note && note.c === own ? note : own ? { ...HERE, c: own } : null;
    if (!first) return;
    trail.current = [];
    trail.current[first.d] = now.current = first;
    setAt(first);
  }, []);
  useEffect(() => {
    const path = window.location.pathname;
    const step = () => {
      // the page may still be here while the next one loads: whoever turns round meanwhile comes back to where they were
      if (window.location.pathname !== path) { left.current = true; return; }
      const c = inAddress(), own = window.history.state?.vmMap, { d } = now.current, t = trail.current;
      const same = left.current && t[d];
      left.current = false;
      // a step the browser made by itself: a client's link pasted into this same tab. As if the page had been opened with it.
      if (!window.history.state) { aimed.current = null; out.current = false; go({ ...HERE, c }, "replaceState"); return; }
      // all the way out, on a page that was opened with a client already in its address
      if (out.current) { out.current = false; if (c) { aimed.current = null; go(HERE, "replaceState"); return; } }
      now.current = [aimed.current, own, same, t[d - 1], t[d + 1], ...t].find((x) => x && x.c === c) || { ...HERE, c, d: c ? 1 : 0 };
      aimed.current = null;
      setAt(now.current);
    };
    window.addEventListener("popstate", step);
    return () => window.removeEventListener("popstate", step);
  }, [go]);
  // After every change of what is shown, a refresh of the data included. A note that is there is always the right one: on a
  // press of Back the router redraws the page before `step` hears of it, so `now` can still be the step just left. It is
  // added to what the router keeps on the same step, without which Back would load the whole page again.
  useEffect(() => {
    const x = now.current, state = window.history.state;
    if (!left.current && x.c === inAddress() && !state?.vmMap) window.history.replaceState({ ...state, vmMap: x }, "");
  });
  return useMemo(() => ({
    at, now,
    /** One step further in. */
    push: (to) => go({ ...now.current, ...to, d: now.current.d + 1 }, "pushState"),
    /** The same step, somebody else. */
    swap: (to) => go({ ...now.current, ...to }, "replaceState"),
    /** One step back out: the browser's own, or nobody open when the page was opened on them. */
    back: () => {
      const { d } = now.current;
      if (!d) { go({ ...now.current, c: null }, "replaceState"); return; }
      aimed.current = trail.current[d - 1] || null;
      window.history.back();
    },
    /** Out of everything that was opened: everybody again. */
    home: () => {
      const { d } = now.current;
      if (!d) { go(HERE, "replaceState"); return; }
      aimed.current = trail.current[0] || null;
      out.current = true;
      window.history.go(-d);
    },
  }), [at, go]);
}

/* ---------------------------------------------------------------- addresses looked up while the page is open */
const ONCE = 24;        // at most this many in one visit

/** Places found for clients only their town was known of: { [key]: { at, how, r } }. A few at a time, only while the page is in view. */
function useFound(clients) {
  const [found, setFound] = useState({});
  const list = useRef(clients);
  useEffect(() => {
    let over = false;
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    (async () => {
      await wait(1500);
      const asked = askedBefore(), ask = list.current.filter((c) => c.ask && !asked[c.ask]).slice(0, ONCE);
      for (let i = 0; i < ask.length && !over; i += 4) {
        while (document.hidden && !over) await wait(2000);
        if (over) return;
        const part = ask.slice(i, i + 4);
        const res = await fetch("/api/client-map", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ keys: part.map((c) => c.key) }) }).catch(() => null);
        if (!res?.ok || over) return;
        const { places = [] } = await res.json().catch(() => ({}));
        rememberAsked(part.map((c) => c.ask));
        if (places.length && !over) setFound((f) => ({ ...f, ...Object.fromEntries(places.map(({ key, ...p }) => [key, p])) }));
      }
    })();
    return () => { over = true; };
  }, []);
  return found;
}

/* ---------------------------------------------------------------- what stands over the map */
/** How much of each side of the map is covered, and the smaller boxes over it, in the map's own pixels. */
function coversOf(root, open) {
  // the app is drawn at 90% on a computer and the map is not: offsets are the app's, the map wants its own
  const k = root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth : 1;
  const box = (sel) => {
    const n = root.querySelector(sel);
    return n?.offsetWidth ? { x0: n.offsetLeft * k, y0: n.offsetTop * k, x1: (n.offsetLeft + n.offsetWidth) * k, y1: (n.offsetTop + n.offsetHeight) * k } : null;
  };
  const width = root.offsetWidth * k, stage = root.querySelector(".cm-map"), credit = root.querySelector(".leaflet-control-attribution");
  const boxes = [];
  if (credit?.offsetWidth) {
    const m = stage.getBoundingClientRect(), a = credit.getBoundingClientRect();
    boxes.push({ x0: a.left - m.left, y0: a.top - m.top, x1: a.right - m.left, y1: a.bottom - m.top });
  }
  // the bar at the top is as wide as its room; what is drawn begins with its first figure, or its first button
  const bar = box(".cm-top"), first = root.querySelector(".cm-figs a, .cm-add");
  if (bar) boxes.push({ ...bar, x0: bar.x0 + first.offsetLeft * k });
  for (const s of [".cm-tools", ".cm-home"]) { const b = box(s); if (b) boxes.push(b); }
  if (window.matchMedia(PHONE).matches) {
    // the list's rounded top lies over the map's lower edge, and the sheet takes more of it
    return { l: 0, r: 0, t: 0, b: Math.max(open ? stage.getBoundingClientRect().bottom - window.innerHeight * 0.4 : 0, 18), boxes };
  }
  const side = box(".cm-side"), card = open ? box(".cm-card") : null, tools = box(".cm-tools");
  return { l: side ? side.x1 : 0, r: card ? width - card.x0 : 0, t: 0, b: 0, above: bar?.y1 || 0, below: tools ? root.offsetHeight * k - tools.y0 : 0, boxes };
}

/* ---------------------------------------------------------------- the list */
function Row({ c, small, time, waits, on, onOpen }) {
  return (
    <li>
      <button type="button" className={"cm-row" + (waits ? " w" : "")} data-key={c.key} aria-current={on ? "true" : undefined} onClick={(e) => onOpen(c.key, e.detail === 0)}>
        <span className="cm-ini" aria-hidden="true">{initials(c.full, "•")}</span>
        <span className="cm-tx"><b>{c.full}</b><small>{small}</small></span>
        {time && <time>{time}</time>}
      </button>
    </li>
  );
}

/** @param {{ first: Awaited<ReturnType<typeof import("./clients.js").mapDay>> }} p  the day as the page opens with it */
export default function ClientMap({ first }) {
  const [day, read] = useDay(first);
  const { lang, todayKey, date, clients, days, places, towns, figures, labels } = day;
  const D = (key, vars) => dt(key, lang, vars);
  const { done, tick, restore } = useTicks(todayKey);
  const acts = useActions({ lang, todayKey, refresh: read });
  const [tab, setTab] = useState("all");
  const [more, setMore] = useState(false);
  const [ready, setReady] = useState(0);   // which map this is: one that had to be made again is told everything again
  const [failed, setFailed] = useState(false);
  const [whole, setWhole] = useState(true);
  const [put, setPut] = useState("");
  const { at, now, push, swap, back, home } = useTrail();
  const found = useFound(clients);

  /* ---- who is on the list and on the map */
  const all = useMemo(() => clients.map((c) => {
    const waits = !!c.move && !done[c.move.key];
    // a place found meanwhile stands until the page's own data knows it
    const place = c.how !== "pin" && c.how !== "street" ? found[c.key] : null;
    return { ...c, ...place, waits, line: waits ? c.move.brief : c.line };
  }), [clients, found, done]);
  const byKey = useMemo(() => new Map(all.map((c) => [c.key, c])), [all]);
  const open = at.c ? byKey.get(at.c) || null : null;
  const inside = useMemo(() => (at.in ? all.filter((c) => at.in.keys.includes(c.key)) : all), [all, at.in]);
  const waiting = inside.filter((c) => c.waits), rest = inside.filter((c) => !c.waits);
  const agenda = days.map((d) => ({ ...d, items: d.items.filter((v) => inside.some((c) => c.key === v.key)) })).filter((d) => d.items.length);
  const visitsN = agenda.reduce((n, d) => n + d.items.length, 0), away = all.filter((c) => c.move && !c.waits).length;
  const numbers = { all: inside.length, wait: waiting.length, visits: visitsN };
  const inOrder = [...waiting, ...rest], placed = inOrder.filter((c) => c.at), off = inOrder.filter((c) => !c.at);
  const offShown = more || off.length <= OFF_SHOW + 1 ? off : off.slice(0, OFF_SHOW);
  const order = tab === "wait" ? waiting.map((c) => c.key) : tab === "visits" ? [...new Set(agenda.flatMap((d) => d.items.map((v) => v.key)))] : [...placed, ...off].map((c) => c.key);

  const items = useMemo(() => all.filter((c) => c.at && (c.key === at.c || tab === "all" || (tab === "wait" ? c.waits : c.visits.length)))
    .map((c) => ({ key: c.key, name: c.name, full: c.full, town: c.town, spot: c.spot, at: c.at, how: c.how, waits: c.waits, line: c.line, r: c.r, hours: c.visits.length ? c.visits.map((v) => v.when) : [""] })), [all, tab, at.c]);

  /* ---- the map */
  const root = useRef(null), box = useRef(null), map = useRef(null), here = useRef(null), looked = useRef(false);
  function show(key, byKeyboard) {
    here.current.keyboard = byKeyboard;
    if (now.current.c) swap({ c: key }); else push({ c: key });
  }
  const look = JSON.stringify(open?.at ? ["client", at.c, open.at, open.how] : at.c ? ["client", at.c] : at.in ? ["area", at.in.keys] : ["whole", tab]);
  useEffect(() => { here.current = { ...here.current, open: !!open, show, group: (g, byKeyboard) => { here.current.keyboard = byKeyboard; push({ in: g, c: null }); } }; });
  useEffect(() => {
    let left = false, wait = 0;
    // the map's own code comes after the page; on a weak line it is asked for again before the page says it is missing
    const make = (more) => openMap(box.current, {
      lang, towns, photo: labels.photo, gone: () => left, covers: () => coversOf(root.current, here.current.open),
      onClient: (key, k) => here.current.show(key, k), onGroup: (g, k) => here.current.group(g, k), onView: setWhole,
    }).then((v) => { if (left) v?.destroy(); else { map.current = v; looked.current = false; setFailed(false); setReady((n) => n + 1); } },
      () => { if (!left) { if (more) wait = setTimeout(make, 2500, more - 1); else setFailed(true); } });
    make(2);
    return () => { left = true; clearTimeout(wait); map.current?.destroy(); map.current = null; };
    // the map is made once; what it shows is given to it below
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { map.current?.set({ items, places, view: tab, open }); }, [ready, items, places, tab, open]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const [type, x] = JSON.parse(look);
    map.current.look(type === "area" ? { type, keys: x } : { type }, !looked.current);
    looked.current = true;
  }, [ready, look]);

  /* ---- in and out */
  const toWhole = () => { if (now.current.d || now.current.c || now.current.in) home(); else map.current?.look({ type: "whole" }); };
  function pick(k) {
    setTab(k); setMore(false);
    if (now.current.c || now.current.in) toWhole();
  }
  const following = (key, list = order) => { const i = list.indexOf(key); return list.length > 1 || i < 0 ? list[(i + 1) % list.length] : null; };
  function leave(c) {
    const next = following(c.key, waiting.map((x) => x.key));
    tick(c.move.key);
    setPut(D("mp_left", { name: c.full }));
    if (next) swap({ c: next }); else back();
  }
  // a client who is no longer in the data (converted, archived, lost): the card has nothing to say
  const gone = !!at.c && !byKey.has(at.c);
  useEffect(() => { if (gone) swap({ c: null }); }, [gone, swap]);
  useEffect(() => {
    if (!at.c) return;
    const key = (e) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector('.overlay, .mm-list, [role="dialog"]')) back(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [at.c, back]);
  // the open row is kept in view, and the keyboard goes where the reader went
  const before = useRef(null);
  useEffect(() => {
    const byKeyboard = here.current.keyboard, phone = window.matchMedia(PHONE).matches, was = before.current;
    before.current = at.c;
    const row = (key) => [...root.current.querySelectorAll(".cm-row")].find((n) => n.dataset.key === key);
    if (at.c && !phone) row(at.c)?.scrollIntoView({ block: "nearest" });
    if (at.c && byKeyboard) root.current.querySelector(".cm-card h2")?.focus({ preventScroll: true });
    if (!at.c && was && byKeyboard) row(was)?.focus({ preventScroll: phone });
    if (!at.c && at.in && byKeyboard) root.current.querySelector(".cm-in b")?.focus({ preventScroll: true });
  }, [at.c, at.in]);

  const line = (c) => <Row key={c.key} c={c} small={c.line} time={c.waits ? c.move.ago : ""} waits={c.waits} on={c.key === at.c} onOpen={show} />;
  const empty = !clients.length;

  return (
    <div className={"cm" + (open ? " open" : "")} ref={root}>
      <section className="cm-side" aria-label={D("map_btn")}>
        <header className="cm-hi">
          <Link href="/dashboard" className="back-link cm-back">{labels.home}</Link>
          <h1>{D("map_btn")}</h1>
          <p>{date}</p>
        </header>
        {!empty && (
          <div className="cm-tabs" role="group" aria-label={D("map_btn")}>
            {TABS.map((k) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => pick(k)}>{D("mp_" + k)}<span>{numbers[k]}</span></button>
            ))}
          </div>
        )}
        {at.in && (
          <div className="cm-in">
            <span><b tabIndex={-1}>{at.in.name}</b><small>{tab === "visits" ? D("mp_n_v", { n: visitsN }) : [D("mp_n", { n: inside.length }), waiting.length > 0 && D("mp_n_w", { n: waiting.length })].filter(Boolean).join(", ")}</small></span>
            <button type="button" className="dx-btn" onClick={toWhole}>{D("mp_whole")}</button>
          </div>
        )}
        <div className="cm-rows">
          {empty ? (
            <div className="cm-none">
              <b>{D("mp_empty_h")}</b><p>{D("mp_empty_p")}</p>
              <div className="cm-first">
                <NewQuoteOffline className="dx-new">{D("mp_first")}</NewQuoteOffline>
                <Link href="/leads?new=1" className="dx-btn">{D("mp_add_lead")}</Link>
              </div>
            </div>
          ) : tab === "visits" ? (
            agenda.length ? agenda.map((d) => (
              <div key={d.day} className="cm-day">
                <h2>{d.label}</h2>
                <ul>{d.items.map((v, i) => { const c = byKey.get(v.key); return <Row key={v.key + i} c={c} small={v.what} time={v.hour} waits={c.waits} on={c.key === at.c} onOpen={show} />; })}</ul>
              </div>
            )) : <div className="cm-none"><b>{D("mp_visits_0")}</b><p>{D("mp_visits_p")}</p></div>
          ) : tab === "wait" ? (
            waiting.length ? <ul>{waiting.map(line)}</ul> : <div className="cm-none"><b>{D("mp_none_h")}</b><p>{D("mp_none_p")}</p></div>
          ) : (
            <>
              {placed.length > 0 && <ul>{placed.map(line)}</ul>}
              {off.length > 0 && (
                <div className="cm-day">
                  <h2>{D("mp_off_h")}<small>{D("mp_off_p", { n: off.length })}</small></h2>
                  <ul>{offShown.map(line)}</ul>
                  {offShown.length < off.length && <button type="button" className="dx-link cm-more" onClick={() => setMore(true)}>{D("mp_off_more", { n: off.length - offShown.length })}</button>}
                </div>
              )}
            </>
          )}
          {away > 0 && !at.in && tab !== "visits" && (
            <p className="cm-away">{D("away", { n: away })}<button type="button" className="dx-link" onClick={restore}>{D("back")}</button></p>
          )}
        </div>
      </section>

      {/* the map, and what lies on it; on a phone it stands above the list (map.css) */}
      <div className="cm-stage">
        <div className="cm-map" ref={box} role="application" aria-label={D("mp_aria")} />
        {failed && <div className="cm-fail" role="status"><p>{D("mp_fail")}</p><button type="button" className="cm-add" onClick={() => window.location.reload()}>{D("mp_again")}</button></div>}
        <Link href="/dashboard" className="back-link cm-home">{labels.home}</Link>
        <div className={"cm-tools" + (whole ? " whole" : "")}>
          {!empty && <p className="cm-legend"><span className="w">{D("mp_key_w")}</span><span>{D("mp_key_c")}</span></p>}
          <div className="cm-zoom">
            <button type="button" aria-label={D("mp_in")} title={D("mp_in")} onClick={() => map.current?.zoom(1)}><Plus size={17} aria-hidden="true" /></button>
            <button type="button" aria-label={D("mp_out")} title={D("mp_out")} onClick={() => map.current?.zoom(-1)}><Minus size={17} aria-hidden="true" /></button>
          </div>
          {/* with a town open the list says it, beside the town's name */}
          {!at.in && <button type="button" className="cm-whole" disabled={whole && !at.c} onClick={toWhole}>{D("mp_whole")}</button>}
        </div>
      </div>

      {/* before the first client the list has the same two buttons */}
      {!empty && (
        <div className="cm-top">
          {figures.length > 0 && (
            <div className="cm-figs">
              {figures.map((f) => <Link key={f.label} href={f.href}><span>{f.label}</span><b>{f.value}</b></Link>)}
            </div>
          )}
          <Link href="/leads?new=1" className="cm-add"><UserPlus size={16} strokeWidth={2.1} aria-hidden="true" />{D("mp_add_lead")}</Link>
          <NewQuoteOffline className="cm-add"><FilePlus2 size={16} strokeWidth={2.1} aria-hidden="true" />{labels.quote}</NewQuoteOffline>
        </div>
      )}

      <ClientCard c={open} acts={acts} labels={labels} lang={lang} next={at.c && order.some((k) => k !== at.c) ? () => swap({ c: following(at.c) }) : null} onLeave={leave} onClose={back} />
      <SaidAloud said={acts.said} labels={labels} lang={lang} />
      <p className="sr" role="status">{put}</p>
      {acts.dialog}
    </div>
  );
}
