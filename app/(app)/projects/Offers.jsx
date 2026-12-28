"use client";
// app/(app)/projects/Offers.jsx — the Oferte page: the four stages with their sums, short cards under them with whoever waits for
// the installer first, and the pressed offer open at the side (OfferPanel.jsx) while the cards make room for it; on a phone it
// fills the screen. A step is taken from there or from the card, says what it did in a line at the bottom, and can be undone
// from the same line where that is possible. What needs a yes (signed, deleted) asks in the window every page uses
// (components/ChangeHost.jsx). The open offer is in the page's address (/projects#<id>): components/side/page.js.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Map as MapIcon, Plus, Search } from "lucide-react";
import { duplicateProject, planOffer, regenerateProposal } from "../../../lib/actions.js";
import { feeHoldAnswer, offerLink, sendOffer } from "../../../lib/sendOffer.js";
import { requestChange } from "../../../lib/changeClient.js";
import { isStandalone, openPdfInApp } from "../../../lib/openPdf.js";
import { showPreparing } from "../../../lib/preparingTab.js";
import { finds, following } from "../../../lib/contacts.js";
import { dayWhen, lct } from "../../../lib/contactText.js";
import { oft } from "../../../lib/offersText.js";
import { ct } from "../../../lib/changeText.js";
import { ovt } from "../../../lib/offerVersionText.js";
import { t } from "../../../lib/i18n.js";
import { drawn, idOf, inAddress, isPhone, kept, useNear, useOnPanel, useOpened, usePhone, usePlaces, useSaid } from "../../../components/side/page.js";
import { Said, rich } from "../../../components/side/Parts.jsx";
import { openNewOffer } from "../../../components/NewOfferHost.jsx";
import { st } from "./[id]/steps/text.js";
import AutoRefresh from "../dashboard/AutoRefresh.jsx";
import OfferCard from "./OfferCard.jsx";
import OfferPanel from "./OfferPanel.jsx";

const STEP = 12;                                                    // cards added by "show more"
const FIRST = { now: STEP, rest: 8, won: 4, lost: 4, view: STEP };  // and shown at first in each group
const SORT = { now: null, new: (a, b) => b.made - a.made, sum: (a, b) => b.gross - a.gross };
const nothing = () => () => {};
/** This site's own address, for the link a client gets. */
const useOrigin = () => useSyncExternalStore(nothing, () => window.location.origin, () => "");

export default function Offers({ day, q0 = "", only0 = "" }) {
  const { lang, todayKey, company } = day, W = (key, vars) => oft(key, lang, vars);
  const router = useRouter(), phone = usePhone(), origin = useOrigin();
  const [q, setQ] = useState(q0), [only, setOnly] = useState(only0), [sort, setSort] = useState("now"), [view, setView] = useState(!!day.view);
  const [shown, setShown] = useState(only0 ? { ...FIRST, [only0]: STEP } : FIRST);
  const [ask, setAsk] = useState(null);       // { id, how: "send"|"later"|"talked"|"wrote" }: the question the open offer asks now
  const [pick, setPick] = useState(false);    // choosing a day to come back to it
  const [picked, setPicked] = useState(null); // a Set while several are being chosen
  const [said, say] = useSaid();              // { text, undo?, bad? }
  const [busy, setBusy] = useState(""), [pending, start] = useTransition();
  const root = useRef(null), find = useRef(null), heir = useRef("");

  const found = useMemo(() => {
    const ids = view && day.view ? new Set(day.view.ids) : null;
    const list = day.offers.filter((o) => (!only || o.stage === only) && (!ids || ids.has(o.id)) && finds(o.find, q));
    return SORT[sort] ? [...list].sort(SORT[sort]) : list;
  }, [day.offers, day.view, only, view, sort, q]);
  const waiting = found.filter((o) => o.now);

  const { at, open, close } = useOpened({ base: () => window.location.pathname + window.location.search, keep: { q, only, sort, view } });
  const now = day.offers.find((o) => o.id === at.id) || null;
  const place = usePlaces(now), next = now && following(waiting, now.id), onPanel = useOnPanel(now);
  const asked = ask && ask.id === at.id ? ask.how : null;

  /** The keyboard goes there once the page has been drawn; never away from a window, or from a question that has just opened in the offer. */
  const focus = useCallback((sel) => drawn(() => {
    if (document.querySelector(".overlay") || (sel === ".ct h2" && root.current?.querySelector(".of-ask, .of-later"))) return;
    root.current?.querySelector(sel)?.focus({ preventScroll: true });
  }), []);
  /** The answer in the window was no: back to the button that asked, or to the menu when it came from there. */
  const backTo = (el) => drawn(() => (el?.isConnected ? el : root.current?.querySelector(".of-links .mm-btn"))?.focus({ preventScroll: true }));
  /* a deleted offer had the keyboard on its card: the one after it takes it */
  useEffect(() => {
    const id = heir.current;
    heir.current = "";
    if (id) drawn(() => { if (document.activeElement === document.body) focus(`.cc[data-id="${id}"] h3 button`); });
  }, [day.offers, focus]);

  /* what was typed and pressed above the list before leaving for an offer; and a link that names one offer opens that one */
  useLayoutEffect(() => {
    const was = kept();
    if (!was || was.sort === undefined) return;
    setQ(was.q); setOnly(was.only); setSort(was.sort); setView(was.view && !!day.view);
    if (was.only) setShown({ ...FIRST, [was.only]: STEP });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  useEffect(() => {
    if (q0 && !idOf(inAddress()) && found.length === 1 && !isPhone()) open(found[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  useEffect(() => { setPick(false); }, [at.id]);
  useNear(root, at.id, focus);

  const show = (id) => { if (ask && ask.id !== id) setAsk(null); setPicked(null); open(id); };
  /** A question about an offer, asked on its page; null puts it away. */
  const question = (o, how) => {
    setPick(false);
    setAsk(how ? { id: o.id, how } : null);
    if (how) { setPicked(null); open(o.id); } else focus(asked === "send" ? '.ct-acts [data-act="send"]' : ".ct h2");
  };
  /** Called or written, from the card or from the page: the link does its work, and an offer still open asks how it went. */
  const reached = (o, how) => { if (o.stage === "sent" || o.stage === "draft") question(o, how); };

  /* ---------------------------------------------------------------- the message and the link */
  const written = (o, key, code) => W(key, { hello: o.client ? W("hello", { client: o.client }) : W("hello_0"), company, url: `${origin}/p/${code}` });
  const goes = (via, o, text) => ({
    whatsapp: `https://wa.me/${o.wa}?text=${encodeURIComponent(text)}`, viber: `viber://forward?text=${encodeURIComponent(text)}`,
    email: `mailto:${encodeURIComponent(o.mail).replace("%40", "@")}?subject=${encodeURIComponent(W("msg_subject", { company }))}&body=${encodeURIComponent(text)}`,
  }[via]);
  const alive = (o) => o.stage === "sent" && !!o.code && !o.over && !!origin;
  /** Writing about an offer the client can open right now: the two apps, with the message and the link in it. */
  const chat = (o) => { if (!alive(o) || !o.wa) return null; const text = written(o, "msg_back", o.code); return { wa: goes("whatsapp", o, text), viber: goes("viber", o, text) }; };
  /** Sending it again needs nothing from the server while the link is valid: a plain link, so no app is ever blocked. */
  const direct = (o, via) => (via !== "link" && alive(o) ? goes(via, o, written(o, "msg_send", o.code)) : null);
  const copyLink = async (code) => {
    const url = `${origin}/p/${code}`;
    try { await navigator.clipboard.writeText(url); } catch { window.prompt(ct("copy", lang), url); }
  };
  const wrong = (e, other) => ({ bad: true, text: e?.message === "price_range" ? t("elec_price_offer", lang) : e?.message === "no_system" ? st("no_system_offer", lang) : navigator.onLine === false ? ct("e_offline", lang) : other });

  /** The offer on its way: a draft becomes one the client has, an expired one is valid again, and then the app opens with the message written. */
  function send(o, via) {
    // opened inside the press, or a phone's browser does not let it open at all
    const tab = via === "whatsapp" ? window.open("", "_blank") : null, draft = o.stage === "draft";
    setBusy("send" + via);
    start(async () => {
      try {
        const code = alive(o) ? o.code : draft || !o.code ? await sendOffer(o.id, via) : feeHoldAnswer(await regenerateProposal(o.id)).code;
        const href = goes(via, o, written(o, "msg_send", code));
        if (via === "link") await copyLink(code); else if (tab) { tab.opener = null; tab.location.href = href; } else window.location.href = href;
        if (draft) { setAsk(null); focus(".ct h2"); } else setAsk({ id: o.id, how: "later" });
        say({ text: draft ? W("ok_sent", { name: o.title }) : o.over ? W("ok_renewed") : W("ok_link") });
        router.refresh();
      } catch (e) { tab?.close(); say(wrong(e, t("send_fail", lang))); }
      setBusy("");
    });
  }

  /* ---------------------------------------------------------------- what is recorded */
  function plan(o, key) {
    setBusy("plan");
    start(async () => {
      const r = await planOffer(o.id, key).catch(() => null);
      setBusy("");
      if (!r?.ok) { say({ bad: true, text: lct("bad", lang) }); return; }
      setAsk(null); setPick(false);
      say({ text: key ? W("ok_again", { name: o.title, when: dayWhen(key, todayKey, lang) }) : W("ok_day_x", { name: o.title }), undo: () => undo(o, () => planOffer(o.id, r.was)) });
      focus(".ct h2");
    });
  }
  function undo(o, back) {
    say(null);
    start(async () => {
      const r = await back().catch(() => null);
      say(r?.ok ? { text: lct("undone", lang) } : { bad: true, text: lct("bad", lang) });
      if (r?.ok) { router.refresh(); if (at.id) { open(o.id); focus(".ct h2"); } }
    });
  }
  function change(o, kind) {
    const from = document.activeElement;
    // the pressed button rests while the window is open; from the offer's name the window takes the keyboard, and gives it back there
    root.current?.querySelector(".ct h2")?.focus({ preventScroll: true });
    setBusy(kind);
    start(async () => {
      const r = await requestChange({ kind, ids: [o.id] }).catch(() => null);
      setBusy("");
      if (!r?.ok || !r.changed) backTo(from);
      if (!r) { say({ bad: true, text: ct("e_offline", lang) }); return; }
      if (!r.ok || !r.changed) return;   // the person went back, or the window has already said why not
      setAsk(null); setPick(false);
      if (kind === "delete") {
        const cards = [...(root.current?.querySelectorAll(".cc") || [])], i = cards.findIndex((c) => c.dataset.id === o.id);
        heir.current = (cards[i + 1] || cards[i - 1])?.dataset.id || "";
        close(); say({ text: W("ok_gone", { name: o.title }) }); router.refresh(); return;
      }
      // an offer reopens as one the client has when it has a link: a draft whose link was only looked at would come back as sent
      const back = kind === "lost" && (o.stage === "sent" || (o.stage === "draft" && !o.code));
      say({ text: W(kind === "reopen" ? (o.code ? "ok_open" : "ok_draft") : "ok_" + kind, { name: o.title }), ...(back ? { undo: () => undo(o, () => requestChange({ kind: "reopen", ids: [o.id] })) } : {}) });
      router.refresh();
      focus(".ct h2");
    });
  }
  function changeAll(kind) {
    const ids = [...picked], from = document.activeElement;
    setBusy("all" + kind);
    start(async () => {
      const r = await requestChange({ kind, ids }).catch(() => null);
      setBusy("");
      if (!r?.ok) backTo(from);
      if (!r) { say({ bad: true, text: ct("e_offline", lang) }); return; }
      if (!r.ok) return;
      setPicked(null); focus(".of-several");
      say({ text: W(kind === "delete" ? "ok_many_gone" : "ok_many", { n: r.changed || 0 }) });
      router.refresh();
    });
  }
  function duplicate(o) {
    setBusy("dup");
    start(async () => {
      const id = await duplicateProject(o.id).catch(() => null);
      setBusy("");
      if (id) router.push(`/projects/${id}`); else say({ bad: true, text: ct("e_other", lang) });
    });
  }

  /* ---------------------------------------------------------------- looking at it, as the client would */
  function look(o) {
    const tab = window.open("", "_blank"), url = `/offer-preview/${o.id}`;
    showPreparing(tab, { title: ovt("preparing", lang), note: ovt("preparing_note", lang), lang });
    if (tab) { tab.opener = null; tab.location.href = url; } else router.push(url);
  }
  function pdf(o) {
    const inApp = isStandalone(), tab = inApp ? null : window.open("", "_blank");
    if (!inApp) showPreparing(tab, { title: t("pdf_preparing", lang), note: t("pdf_preparing_note", lang), lang });
    setBusy("pdf");
    start(async () => {
      try {
        const url = `/api/proposal/${o.code && o.stage !== "draft" ? o.code : (await offerLink(o.id)).code}/pdf`;
        if (inApp) openPdfInApp(url, o.title); else if (tab) tab.location.href = url; else window.location.href = url;
      } catch (e) { tab?.close(); say(wrong(e, t("pdf_fail", lang))); }
      setBusy("");
    });
  }

  useEffect(() => {
    const key = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector(".ld-dlg, .dx-pal-wrap, .overlay")) return;
      if (!at.id) {
        const card = document.activeElement?.closest?.(".cc")?.dataset.id;
        if (picked) { setPicked(null); focus(card ? `.cc[data-id="${card}"] h3 button` : ".of-several"); }
        return;
      }
      if (pick) { setPick(false); focus('.ct-next [data-act="again"]'); return; }
      if (asked) { setAsk(null); focus(asked === "send" ? '.ct-acts [data-act="send"]' : ".ct h2"); return; }
      close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [at.id, pick, picked, asked, close, focus]);

  /* ---------------------------------------------------------------- the list */
  const doing = pending ? busy : "";
  const acts = { ask: question, reached, chat, direct, send, plan, change, duplicate, view: look, pdf, copy: async (o) => { await copyLink(o.code); say({ text: W("ok_link") }); }, busy: doing };
  const narrow = (stage) => { setView(false); setOnly(stage); setShown(stage ? { ...FIRST, [stage]: STEP } : FIRST); };
  /* on a phone not into the search box: its keyboard would cover the offers just asked for */
  const all = () => { narrow(""); setQ(""); if (isPhone()) focus(".of-sort select"); else find.current?.focus(); };
  const choose = (id) => setPicked((was) => { const n = new Set(was); if (!n.delete(id)) n.add(id); return n; });
  /* the button goes away with the last cards, so the keyboard moves on to the first one it brought */
  const more = (key) => { const n = shown[key]; setShown((s) => ({ ...s, [key]: n + STEP })); focus(`[data-group="${key}"] li:nth-child(${n + 1}) h3 button`); };

  const none = !day.offers.length, narrowed = !!only || view;
  const groups = (view ? [["view", day.view.label, found]] : [
    ["now", lct("g_now", lang), waiting],
    ["rest", W("g_rest"), found.filter((o) => !o.now && (o.stage === "draft" || o.stage === "sent"))],
    ["won", W("st_won"), found.filter((o) => o.stage === "won")],
    ["lost", W("st_lost"), found.filter((o) => o.stage === "lost")],
  ]).filter(([, , list]) => list.length);
  const tools = (
    <div className="of-tools">
      {narrowed ? <button type="button" className="ct-link" onClick={all}>{W("all")}</button> : null}
      <label className="of-sort"><select value={sort} aria-label={W("order")} onChange={(e) => setSort(e.target.value)}>{Object.keys(SORT).map((k) => <option key={k} value={k}>{W("o_" + k)}</option>)}</select><ChevronDown size={16} aria-hidden="true" /></label>
    </div>
  );

  return (
    <div className={"cts ofs" + (now ? " open" : "")} ref={root}>
      <AutoRefresh />
      <div className="cts-page" inert={!!now && phone}>
        <div className="of-page">
          <header className="cts-head">
            <div><h1>{day.title}</h1><p>{rich(day.line)}</p></div>
            {none ? null : (
              <div className="cts-tools">
                <label className="cts-find">
                  <Search size={17} aria-hidden="true" />
                  <input ref={find} type="search" value={q} placeholder={W("find")} aria-label={W("find")} autoComplete="off" enterKeyHint="search" onChange={(e) => { setQ(e.target.value); setShown(only ? { ...FIRST, [only]: STEP } : FIRST); }} />
                </label>
                <Link className="dx-btn of-map" href="/dashboard/map" aria-label={W("map")}><MapIcon size={17} aria-hidden="true" /><span>{W("map")}</span></Link>
                <button type="button" className="dx-new of-new" aria-haspopup="dialog" aria-label={t("btn_new_quote", lang)} onClick={openNewOffer}><Plus size={17} aria-hidden="true" /><span>{t("btn_new_quote", lang)}</span></button>
              </div>
            )}
          </header>
          {none ? <NoOffers lang={lang} /> : (
            <>
              <div className="of-band" role="group" aria-label={W("stages")}>
                {day.band.map((s) => (
                  <button key={s.key} type="button" className="of-st" data-stage={s.key} aria-pressed={only === s.key} onClick={() => narrow(only === s.key ? "" : s.key)}><span>{s.label}</span><b>{s.sum}</b><small>{s.count}</small></button>
                ))}
              </div>
              <div className="cts-body">
                {picked ? (
                  <div className="of-many" role="group" aria-label={W("several")}>
                    <b aria-live="polite">{t("bulk_selected", lang, { n: picked.size })}</b>
                    <button type="button" className="dx-btn" disabled={pending || !picked.size} aria-busy={doing === "allwon"} onClick={() => changeAll("won")}>{ct("bulk_won", lang)}</button>
                    <button type="button" className="dx-btn" disabled={pending || !picked.size} aria-busy={doing === "alllost"} onClick={() => changeAll("lost")}>{ct("bulk_lost", lang)}</button>
                    {day.canDelete ? <button type="button" className="dx-btn del" disabled={pending || !picked.size} aria-busy={doing === "alldelete"} onClick={() => changeAll("delete")}>{ct("del", lang)}</button> : null}
                    <button type="button" className="ct-link" onClick={() => { setPicked(null); focus(".of-several"); }}>{W("s_done")}</button>
                  </div>
                ) : null}
                {!found.length ? (
                  <p className="cts-zero">{q.trim() ? W(narrowed ? "zero_here" : "zero", { q: q.trim() }) : W("zero_view")}<button type="button" className="ct-link" onClick={all}>{W("all")}</button></p>
                ) : groups.map(([key, title, list], i) => (
                  <section key={key} aria-label={title} data-group={key}>
                    <div className="of-cap"><h2>{title}<span>{list.length}</span></h2>{i ? null : tools}</div>
                    <ul className="cc-grid">{list.slice(0, shown[key]).map((o) => <OfferCard key={o.id} o={o} on={o.id === at.id} lang={lang} acts={acts} onOpen={show} picked={picked ? picked.has(o.id) : null} onPick={choose} />)}</ul>
                    {list.length > shown[key] ? <button type="button" className="dx-btn cc-more" onClick={() => more(key)}>{lct("g_more", lang, { n: Math.min(STEP, list.length - shown[key]) })}</button> : null}
                  </section>
                ))}
                <p className="cts-ends">
                  {picked ? null : <button type="button" className="ct-link of-several" onClick={() => { close(); setPicked(new Set()); focus(".oc-tick input"); }}>{W("several")}</button>}
                  <a className="ct-link" href="/api/export-projects">{W("csv")}</a>
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      <aside className="cts-side" inert={!now}>
        {onPanel ? (
          <OfferPanel key={onPanel.id} o={onPanel} place={place} next={next} ask={ask?.id === onPanel.id ? ask.how : null} pick={pick} todayKey={todayKey} lang={lang} back={day.title}
            validFor={day.validFor} canDelete={day.canDelete} acts={acts} onClose={close} onNext={show} onPick={setPick} />
        ) : null}
      </aside>

      <Said said={said} lang={lang} onClose={() => say(null)} />
    </div>
  );
}

/** A firm with no offer yet: what this page will show, with the example offer as a client sees it on the phone. */
function NoOffers({ lang }) {
  const W = (key) => oft(key, lang);
  return (
    <section className="of-none">
      <div className="of-first">
        <div>
          <h2>{rich(W("none_h"))}</h2>
          <p>{W("none_p")}</p>
          <button type="button" className="dx-new" aria-haspopup="dialog" onClick={openNewOffer}><Plus size={17} aria-hidden="true" />{W("none_b")}</button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- one still picture with its frame drawn in, already at the size it is shown */}
        <figure><img src={`/app/oferta-exemplu-${lang}.webp`} width="564" height="1100" alt={W("none_alt")} /></figure>
      </div>
      <ol>{[1, 2, 3].map((n) => <li key={n}><b>{W("none_" + n)}</b><span>{W(`none_${n}p`)}</span></li>)}</ol>
      <small>{W("none_pic")}</small>
    </section>
  );
}
