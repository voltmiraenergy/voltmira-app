"use client";
// app/(app)/leads/Contacts.jsx — the Contacte page: short cards, those who wait for the installer first, and the pressed contact
// open at the side (ContactPanel.jsx) while the cards make room for it; on a phone it fills the screen. Every step is
// recorded from there or from the card, says what it did in a line at the bottom, and can be undone from the same line. The open
// contact is in the page's address (/leads#<id>, and #<id>:address opens the form at the address): components/side/page.js.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ContactRound, Globe, Phone, Search } from "lucide-react";
import { createProjectFromLead, deleteLead, stepLead, updateLead } from "../../../lib/actions.js";
import { finds, following } from "../../../lib/contacts.js";
import { lct } from "../../../lib/contactText.js";
import { t } from "../../../lib/i18n.js";
import { drawn, idOf, inAddress, isPhone, kept, useNear, useOnPanel, useOpened, usePhone, usePlaces, useSaid } from "../../../components/side/page.js";
import { Said } from "../../../components/side/Parts.jsx";
import AutoRefresh from "../dashboard/AutoRefresh.jsx";
import AddLead from "./AddLead.jsx";
import ContactCard from "./ContactCard.jsx";
import ContactPanel from "./ContactPanel.jsx";

const STEP = 12;   // cards shown in a group, and added by "show more"

/* ---------------------------------------------------------------- the page */
export default function Contacts({ day, archive = false, q0 = "" }) {
  const { lang, market, todayKey, visits } = day, W = (key, vars) => lct(key, lang, vars);
  const router = useRouter(), phone = usePhone();
  const [q, setQ] = useState(q0), [shown, setShown] = useState({ now: STEP, rest: STEP });
  const [ask, setAsk] = useState(null);     // { id, how: "talked"|"wrote" }: just called or written, "how did it go?"
  const [pick, setPick] = useState(null);   // "visit" | "again": choosing a time
  const [edit, setEdit] = useState(null);   // the field the form opens at
  const [said, say] = useSaid();            // { text, undo?, bad? }
  const [busy, setBusy] = useState(""), [pending, start] = useTransition();
  const drafts = useRef(new Map()), root = useRef(null), find = useRef(null);

  const everyone = useMemo(() => day.contacts.filter((c) => (c.kind === "archived") === archive), [day.contacts, archive]);
  const found = useMemo(() => everyone.filter((c) => finds(c.find, q)), [everyone, q]);
  const waiting = found.filter((c) => c.now), rest = found.filter((c) => !c.now);

  const { at, open, close } = useOpened({
    base: () => window.location.pathname + (archive ? "?status=archived" : ""), keep: { q },   // the archive's own ?status= stays, never a search
    onHash: (hash) => { if (hash.endsWith(":address")) setEdit("address"); },
  });
  const now = day.contacts.find((c) => c.id === at.id) || null;
  const place = usePlaces(now), next = now && following(waiting, now.id);
  const onPanel = useOnPanel(now);

  /** The keyboard goes there once the page has been drawn; never away from a form that has just opened (a link to the address). */
  const focus = useCallback((sel) => drawn(() => {
    if (sel !== ".ct h2" || !root.current?.querySelector(".ct-form")) root.current?.querySelector(sel)?.focus({ preventScroll: true });
  }), []);

  /* what was searched before leaving for an offer; and a link that names one person opens that one */
  useLayoutEffect(() => {
    if (!q0 && kept()?.q) setQ(kept().q);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  useEffect(() => {
    if (q0 && !idOf(inAddress()) && found.length === 1 && !isPhone()) open(found[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  /* another contact: a time that was being chosen, or a form, belonged to the one before */
  const before = useRef(null);
  useEffect(() => {
    const was = before.current;
    before.current = at.id;
    if (was !== at.id) { setPick(null); if (was) setEdit(null); }
  }, [at.id]);
  useNear(root, at.id, focus);

  const show = (id) => { if (ask && ask.id !== id) setAsk(null); open(id); };

  /** Something was recorded: the contact changes with the page's fresh rows, the line below says what, "Undo" puts it back. */
  function step(c, patch, text, key, away = false) {
    setBusy(key);
    start(async () => {
      const r = await stepLead(c.id, patch).catch(() => null);
      setBusy("");
      if (!r?.ok) { say({ bad: true, text: W(r?.needsDb ? "bad_db" : "bad") }); return; }
      setAsk(null); setPick(null);
      say({ text, undo: () => undo(c, r.was) });
      if (!at.id) return;
      if (!away) { focus(".ct h2"); return; }
      const n = following(waiting, c.id);
      if (n) open(n.id); else close();
    });
  }
  function undo(c, was) {
    say(null);
    start(async () => {
      const r = await stepLead(c.id, was).catch(() => null);
      say(r?.ok ? { text: W("undone") } : { bad: true, text: W("bad") });
      if (r?.ok && at.id) { open(c.id); focus(".ct h2"); }
    });
  }
  function offer(c) {
    if (c.offer) { router.push(c.offer); return; }
    setBusy("offer" + c.id);
    start(async () => {
      const id = await createProjectFromLead(c.id).catch(() => null);
      if (id) router.push(`/projects/${id}`); else say({ bad: true, text: W("bad") });
      setBusy("");
    });
  }
  function save(c, f) {
    setBusy("save");
    start(async () => {
      const note = f.note === c.note ? {} : { note: c.noteHead + f.note };
      const r = await updateLead(c.id, { name: f.name, phone: f.phone, email: f.mail, address: f.addr, monthly_bill: f.bill, channel: f.channel, ...note }).catch(() => null);
      setBusy("");
      if (!r?.ok) { say({ bad: true, text: W("bad") }); return; }
      drafts.current.delete(c.id);
      setEdit(null); focus(".ct-edit");
      say(r.missing?.includes("monthly_bill") ? { bad: true, text: W("bad_part") } : { text: W("ok_saved") });
    });
  }
  function remove(c) {
    setBusy("delete");
    start(async () => {
      const ok = await deleteLead(c.id).then(() => true, () => false);
      setBusy("");
      if (!ok) { say({ bad: true, text: W("bad") }); return; }
      drafts.current.delete(c.id);
      setEdit(null); close();
      say({ text: W("ok_deleted", { name: c.name }) });
    });
  }
  /** Called or written, from the card or from the page: the link does its work, and the page asks how it went. */
  function reached(c, how) {
    if (!["new", "asked", "call", "today"].includes(c.kind)) return;
    setAsk({ id: c.id, how });
    open(c.id);
  }
  const copy = async (text) => { try { await navigator.clipboard.writeText(text); say({ text: W("ok_copied") }); } catch { say({ bad: true, text: W("bad") }); } };

  useEffect(() => {
    const key = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || !at.id || document.querySelector(".ld-dlg, .dx-pal-wrap")) return;
      if (edit) { if (!drafts.current.has(at.id)) { setEdit(null); focus(".ct-edit"); } return; }
      if (pick) { setPick(null); return; }
      close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [at.id, edit, pick, close, focus]);

  const doing = pending ? busy : "";
  const acts = { step, offer, reached, copy, busy: doing };
  /* the button goes away with the last cards, so the keyboard moves on to the first one it brought */
  const more = (key) => { const n = shown[key]; setShown((s) => ({ ...s, [key]: n + STEP })); focus(`[data-group="${key}"] li:nth-child(${n + 1}) h3 button`); };
  const group = (key, title, list) => (list.length ? (
    <section aria-label={title} data-group={key}>
      <h2>{title}<span>{list.length}</span></h2>
      <ul className="cc-grid">{list.slice(0, shown[key]).map((c) => <ContactCard key={c.id} c={c} on={c.id === at.id} lang={lang} acts={acts} onOpen={show} />)}</ul>
      {list.length > shown[key] ? <button type="button" className="dx-btn cc-more" onClick={() => more(key)}>{W("g_more", { n: Math.min(STEP, list.length - shown[key]) })}</button> : null}
    </section>
  ) : null);
  const none = !day.contacts.length;

  return (
    <div className={"cts" + (now ? " open" : "")} ref={root}>
      <AutoRefresh />
      <div className="cts-page" inert={!!now && phone}>
        <header className="cts-head">
          <div>
            <h1>{archive ? W("g_arch") : day.title}</h1>
            <p>{archive ? W("sum_arch") : day.line}</p>
          </div>
          {none ? null : (
            <div className="cts-tools">
              <label className="cts-find">
                <Search size={17} aria-hidden="true" />
                <input ref={find} type="search" value={q} placeholder={t("lead_search", lang)} aria-label={t("lead_search", lang)} autoComplete="off" enterKeyHint="search"
                  onChange={(e) => { setQ(e.target.value); setShown({ now: STEP, rest: STEP }); }} />
              </label>
              <AddLead lang={lang} market={market} onAdded={show} />
            </div>
          )}
        </header>
        <div className="cts-body">
          {none ? <NoContacts ways={day.ways} lang={lang} market={market} onAdded={show} />
            : !found.length ? (
              <p className="cts-zero">{q.trim() ? <>{W("find_none", { q: q.trim() })}<button type="button" className="ct-link" onClick={() => { setQ(""); find.current?.focus(); }}>{W("find_clear")}</button></> : W(archive ? "arch_none" : "sum_clear")}</p>
            ) : <>{group("now", W("g_now"), waiting)}{group("rest", W(archive ? "g_arch" : waiting.length ? "g_rest" : "g_all"), rest)}</>}
          {none ? null : (
            <p className="cts-ends">
              {archive ? <Link className="ct-link" href="/leads">{W("g_back")}</Link>
                : <><Link className="ct-link" href="/activity?view=numbers#channels">{t("lead_attribution", lang)}</Link><Link className="ct-link" href="/leads?status=archived">{W("g_arch")}</Link></>}
            </p>
          )}
        </div>
      </div>

      <aside className="cts-side" inert={!now}>
        {onPanel ? (
          <ContactPanel key={onPanel.id} c={onPanel} place={place} next={next} ask={ask?.id === onPanel.id ? ask.how : null} pick={pick} edit={edit} drafts={drafts.current}
            visits={visits} todayKey={todayKey} lang={lang} market={market} back={day.title} acts={acts}
            onClose={close} onNext={show} onPick={setPick} onEdit={setEdit} onSave={save} onDelete={remove} />
        ) : null}
      </aside>

      <Said said={said} lang={lang} onClose={() => say(null)} />
    </div>
  );
}

const WAY_ICON = { page: Globe, site: Globe, meta: ContactRound };
/** A firm with no contact yet: the ways they arrive (contacts.js), and the one that always works. */
function NoContacts({ ways, lang, market, onAdded }) {
  const W = (key) => lct(key, lang);
  const way = (Icon, key, button) => <li key={key}><Icon size={20} aria-hidden="true" /><span><b>{W("none_" + key)}</b><small>{W(`none_${key}_p`)}</small></span>{button}</li>;
  return (
    <section className="ct-none">
      <h2>{W("none_h")}</h2>
      <p>{W("none_p")}</p>
      <ul>
        {ways.map(([key, href]) => way(WAY_ICON[key], key, <Link className="dx-btn" href={href}>{W(`none_${key}_b`)}</Link>))}
        {way(Phone, "hand", <AddLead lang={lang} market={market} onAdded={onAdded} />)}
      </ul>
    </section>
  );
}

