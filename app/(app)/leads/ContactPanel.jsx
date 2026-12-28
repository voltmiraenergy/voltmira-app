"use client";
// app/(app)/leads/ContactPanel.jsx — one contact's page, at the side of the cards or over the whole of a phone's screen: where
// the house is, where things stand, the ways to reach them (one amber button, only when it is the installer's turn), what can
// come next, what they want, and their details with the form. It decides nothing: every press goes back to Contacts.jsx.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, CalendarPlus, ChevronLeft, FileText, Mail, MessageCircle, Phone, PhoneForwarded, Send, Undo2, UserX, X } from "lucide-react";
import MoreMenu from "../../../components/MoreMenu.jsx";
import { calendars } from "../dashboard/actions.jsx";
import { callbackDays, visitSlots } from "../../../lib/contacts.js";
import { capital, dayWhen, lct, visitWhen } from "../../../lib/contactText.js";
import { CHANNEL_ORDER } from "../../../lib/leadChannels.js";
import { mdDayKey } from "../../../lib/tz.js";
import { emptyText } from "../../../lib/emptyValue.js";
import { nt, billUnit } from "../../../lib/newOfferText.js";
import { dt } from "../../../lib/dashText.js";
import { qft } from "../../../lib/quoteFastText.js";
import { t } from "../../../lib/i18n.js";
import { Pick, Picture, Viber, rich } from "../../../components/side/Parts.jsx";
import { Hot, Source, confirmWays } from "./ContactCard.jsx";

export default function ContactPanel({ c, place, next, ask, pick, edit, drafts, visits, todayKey, lang, market, back, acts, onClose, onNext, onPick, onEdit, onSave, onDelete }) {
  const W = (key, vars) => lct(key, lang, vars);
  const stage = <p className="ct-stage">{c.stage}<Hot c={c} lang={lang} /></p>;
  return (
    <article className="ct" data-id={c.id} aria-label={c.name}>
      <div className="ct-bar">
        <button type="button" className="ct-back" onClick={onClose}><ChevronLeft size={20} aria-hidden="true" />{back}</button>
        {stage}
        <button type="button" className="ct-x" onClick={onClose} aria-label={W("b_close")} title={W("b_close")}><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="ct-roll">
        <header className="ct-hero">
          <Picture c={c} found={place} lang={lang} onAddress={() => onEdit("address")} />
          <div className="ct-say">
            {stage}
            <h2 tabIndex={-1}>{c.name}</h2>
            <p className="ct-why">{rich(c.say)}</p>
            <div className="ct-acts"><Reach c={c} lang={lang} acts={acts} onEdit={onEdit} /></div>
          </div>
        </header>
        <Next c={c} ask={ask} pick={pick} visits={visits} todayKey={todayKey} lang={lang} acts={acts} onPick={onPick} />
        <Wants c={c} lang={lang} />
        {edit ? <Form c={c} at={edit} drafts={drafts} lang={lang} market={market} busy={acts.busy} onCancel={() => { drafts.delete(c.id); onEdit(null); requestAnimationFrame(() => document.querySelector(".ct-edit")?.focus()); }} onSave={onSave} onDelete={onDelete} />
          : <Details c={c} lang={lang} acts={acts} onEdit={onEdit} />}
      </div>
      {next && !edit ? <footer className="ct-foot"><button type="button" className="dx-btn" onClick={() => onNext(next.id)}><span>{W("b_next", { name: next.name })}</span></button></footer> : null}
    </article>
  );
}

/** The ways to reach them; amber only when it is the installer's turn. */
function Reach({ c, lang, acts, onEdit }) {
  const W = (key) => lct(key, lang);
  const call = (go) => (c.tel ? <a className={"ct-b" + (go ? " go" : "")} href={`tel:${c.tel}`} onClick={() => acts.reached(c, "talked")}><Phone size={17} aria-hidden="true" />{W("b_call")} <span>{c.phone}</span></a>
    : c.mail ? <a className={"ct-b" + (go ? " go" : "")} href={`mailto:${c.mail}`} onClick={() => acts.reached(c, "wrote")}><Mail size={17} aria-hidden="true" />{W("b_mail")}</a>
    : <button type="button" className={"ct-b" + (go ? " go" : "")} onClick={() => onEdit("phone")}><Phone size={17} aria-hidden="true" />{W("b_phone")}</button>);
  const wa = c.wa ? <a className="ct-b" href={`https://wa.me/${c.wa}`} target="_blank" rel="noopener noreferrer" onClick={() => acts.reached(c, "wrote")}><MessageCircle size={17} aria-hidden="true" />WhatsApp</a> : null;
  const vb = c.wa ? <a className="ct-b" href={`viber://chat?number=${encodeURIComponent("+" + c.wa)}`} onClick={() => acts.reached(c, "wrote")}><Viber />Viber</a> : null;
  if (c.kind === "visited") return <><button type="button" className="ct-b go" disabled={!!acts.busy} aria-busy={acts.busy === "offer" + c.id} onClick={() => acts.offer(c)}><FileText size={17} aria-hidden="true" />{t("lead_make_quote", lang)}</button>{call()}{wa}</>;
  if (c.kind === "visit") return <><MoreMenu label={W("b_confirm")} items={confirmWays(c, lang, acts.copy)} trigger={{ className: "ct-b", children: <><Send size={17} aria-hidden="true" />{W("b_confirm")}</> }} />{call()}</>;
  const offer = c.offer ? <Link className="ct-b" href={c.offer}><FileText size={17} aria-hidden="true" />{W("b_open")}</Link> : null;
  if (c.kind === "offer") return <>{offer}{call()}{wa}</>;
  if (c.kind === "asked") return <>{call(true)}{wa}{offer}</>;
  return <>{call(c.now)}{wa}{vb}</>;
}

/** What can come next; after a call the same buttons answer the question. */
function Next({ c, ask, pick, visits, todayKey, lang, acts, onPick }) {
  const W = (key, vars) => lct(key, lang, vars), box = useRef(null);
  // a time to choose, or a question to answer, comes into view by itself
  useEffect(() => { if (pick || ask) box.current?.scrollIntoView({ block: "nearest" }); if (pick) box.current?.querySelector(".ct-pick button")?.focus({ preventScroll: true }); }, [pick, ask]);
  const off = !!acts.busy, answered = c.status === "new" ? { status: "contacted" } : {}, clear = c.callback ? { callback_on: null } : {};
  if (c.kind === "offer") return null;
  if (c.kind === "archived") {
    return (
      <section className="ct-next"><div className="ct-row">
        <button type="button" className="ct-n" disabled={off} aria-busy={acts.busy === "back"} onClick={() => acts.step(c, { status: c.linked ? "converted" : "contacted" }, W("ok_restored", { name: c.name }), "back")}><Undo2 size={18} aria-hidden="true" /><span>{W("b_back")}</span></button>
      </div></section>
    );
  }
  const has = c.kind === "visit" || c.kind === "today", written = !c.tel && !!c.mail;
  const b = (Icon, label, on, extra = {}) => <button type="button" className={"ct-n" + (extra["aria-expanded"] ? " on" : "")} disabled={off} onClick={on} {...extra}><Icon size={18} aria-hidden="true" /><span>{label}</span></button>;
  const flip = (k) => () => onPick(pick === k ? null : k);
  const done = c.kind === "new" || c.kind === "asked" ? W("n_done") : c.kind === "call" ? W("n_done_call") : "";
  const visitAt = (iso) => acts.step(c, { visit_at: iso, ...answered, ...clear }, W("ok_visit", { name: c.name, when: visitWhen(iso, todayKey, lang) }), "visit");
  const againOn = (key) => acts.step(c, { callback_on: key, ...answered }, W("ok_again", { name: c.name, when: dayWhen(key, todayKey, lang) }), "again");
  return (
    <section className={"ct-next" + (ask ? " asks" : "")} ref={box}>
      <h3>{W(ask === "wrote" ? "n_wrote" : ask ? "n_called" : "n_title")}</h3>
      {c.kind === "asked" ? null : (
        <div className="ct-row">
          {b(CalendarDays, W(has ? "n_move" : c.kind === "visited" ? "n_more" : "n_visit"), flip("visit"), { "aria-expanded": pick === "visit" })}
          {has ? <MoreMenu label={t("lead_visit_cal", lang)} items={calendars({ uid: `lead-${c.id}@voltmira.com`, start: c.visit.at, minutes: 60, title: c.visit.title, location: c.addr, details: [c.phone, c.note].filter(Boolean).join("\n") }, { calGoogle: dt("cal_google", lang), calFile: dt("cal_file", lang) })}
            trigger={{ className: "ct-n", children: <><CalendarPlus size={18} aria-hidden="true" /><span>{t("lead_visit_cal", lang)}</span></> }} /> : null}
          {c.kind === "visited" ? null : b(FileText, c.est ? qft("from_estimate", lang) : t("lead_make_quote", lang), () => acts.offer(c), { "aria-busy": acts.busy === "offer" + c.id })}
          {has ? null : b(written ? Mail : PhoneForwarded, W(written ? "n_write" : "n_call"), flip("again"), { "aria-expanded": pick === "again" })}
          {b(UserX, W("n_no"), () => acts.step(c, { status: "archived" }, W("ok_archived", { name: c.name }), "no", true), { "aria-busy": acts.busy === "no", "data-quiet": "" })}
        </div>
      )}
      {pick === "visit" ? <Pick key="visit" title={W("p_visit")} slots={visitSlots(visits.filter((v) => v.id !== c.id).map((v) => v.at), todayKey).map((iso) => [iso, capital(visitWhen(iso, todayKey, lang))])} time todayKey={todayKey} lang={lang} busy={off} onPick={visitAt}
        note={clash(c, visits, todayKey, lang)} clear={has ? [W("p_visit_x"), () => acts.step(c, { visit_at: null }, W("ok_visit_x", { name: c.name }), "visit")] : null} />
        : pick === "again" ? <Pick key="again" title={W(written ? "p_write" : "p_call")} slots={callbackDays(todayKey).map((k) => [k, capital(dayWhen(k, todayKey, lang))])} todayKey={todayKey} lang={lang} busy={off} onPick={againOn}
          clear={c.kind === "again" ? [W("p_call_x"), () => acts.step(c, { callback_on: null }, W("ok_call_x", { name: c.name }), "again")] : null} /> : null}
      {done ? <button type="button" className="ct-link" disabled={off} onClick={() => acts.step(c, { status: "contacted", ...clear }, W("ok_done", { name: c.name }), "done")}>{done}</button> : null}
    </section>
  );
}

/** The visit already booked on one of the days offered, so that nobody is promised to two places. */
function clash(c, visits, todayKey, lang) {
  const days = visitSlots([], todayKey).map((iso) => mdDayKey(iso));
  const v = visits.find((x) => x.id !== c.id && days.includes(mdDayKey(x.at)));
  return v ? lct("p_clash", lang, { when: capital(visitWhen(v.at, todayKey, lang)), name: v.name }) : "";
}

function Wants({ c, lang }) {
  if (!c.facts.length && !c.note && !c.wants) return null;
  return (
    <section className="ct-wants">
      <h3>{lct(c.est || c.wants ? "w_title" : "w_known", lang)}</h3>
      {c.facts.length ? <dl>{c.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : null}
      {c.wants ? <p>{c.wants}</p> : null}
      {c.note ? <div className="ct-note"><small>{lct("w_note", lang)}</small><p>{c.note}</p></div> : null}
    </section>
  );
}

function Details({ c, lang, acts, onEdit }) {
  const none = <i>{emptyText(lang)}</i>;
  return (
    <section className="ct-info">
      <header><h3>{lct("d_title", lang)}</h3><button type="button" className="ct-link ct-edit" onClick={() => onEdit("name")}>{lct("d_edit", lang)}</button></header>
      <dl>
        <div><dt>{t("lead_field_phone", lang)}</dt><dd>{c.phone || none}</dd></div>
        <div><dt>{lct("d_mail", lang)}</dt><dd>{c.mail ? <a className="ct-link" href={`mailto:${c.mail}`}>{c.mail}</a> : none}</dd></div>
        <div><dt>{lct("d_addr", lang)}</dt><dd>{c.addr || none}</dd></div>
        <div><dt>{lct("d_from", lang)}</dt><dd><Source c={c} /></dd></div>
      </dl>
      {c.kind === "offer" || c.kind === "asked" ? <button type="button" className="ct-link" disabled={!!acts.busy} onClick={() => acts.step(c, { status: "archived" }, lct("ok_archived", lang, { name: c.name }), "no", true)}>{t("lead_archive", lang)}</button> : null}
    </section>
  );
}

/** Their details. What is typed is kept while another contact is looked at, and given up only by "Cancel". */
function Form({ c, at, drafts, lang, market, busy, onCancel, onSave, onDelete }) {
  const own = { name: c.rawName, phone: c.phone, mail: c.mail, addr: c.addr, bill: String(c.bill), channel: c.channel, note: c.note };
  const [f, setF] = useState(drafts.get(c.id) || own), [sure, setSure] = useState(false), form = useRef(null);
  const W = (key) => lct(key, lang);
  useEffect(() => {
    const el = form.current?.querySelector(`#ct-f-${{ address: "addr", phone: "phone" }[at] || "name"}`);
    el?.focus({ preventScroll: true }); (at === "name" ? form.current : el)?.scrollIntoView({ block: at === "name" ? "start" : "center" });
  }, [at]);
  const set = (k) => (e) => {
    const n = { ...f, [k]: e.target.value };
    setF(n);
    if (Object.keys(own).some((x) => n[x] !== own[x])) drafts.set(c.id, n); else drafts.delete(c.id);
  };
  const field = (k, label, more = {}) => <label>{label}<input id={"ct-f-" + k} name={k} value={f[k]} onChange={set(k)} autoComplete="off" {...more} /></label>;
  return (
    <section className="ct-info">
      <form ref={form} onSubmit={(e) => { e.preventDefault(); onSave(c, f); }}>
        <header><h3>{W("d_title")}</h3></header>
        <div className="ct-form">
          {field("name", t("lead_field_name", lang), { maxLength: 120 })}
          {field("phone", t("lead_field_phone", lang), { maxLength: 40, type: "tel" })}
          {field("mail", W("d_mail"), { maxLength: 160, type: "email" })}
          {field("addr", W("d_addr"), { maxLength: 200 })}
          {field("bill", nt("bill", lang, { u: billUnit(market, lang) }), { maxLength: 12, inputMode: "decimal" })}
          <label>{W("d_from")}<select id="ct-f-channel" name="channel" value={f.channel} onChange={set("channel")}>{CHANNEL_ORDER.map((k) => <option key={k} value={k}>{t("lead_ch_" + k, lang)}</option>)}</select></label>
          <label>{W("w_note")}<textarea id="ct-f-note" name="note" rows={2} maxLength={500} value={f.note} onChange={set("note")} /></label>
        </div>
        {sure ? (
          <footer className="sure" role="alertdialog" aria-label={W("d_sure")}><p>{W("d_sure")}</p>
            <button type="button" className="dx-btn" onClick={() => setSure(false)}>{W("d_keep")}</button>
            <button type="button" className="dx-btn ct-red" disabled={!!busy} aria-busy={busy === "delete"} onClick={() => onDelete(c)}>{W("d_delete")}</button></footer>
        ) : (
          <footer><button type="button" className="ct-link ct-del" onClick={() => setSure(true)}>{t("lead_delete", lang)}</button>
            <button type="button" className="dx-btn" onClick={onCancel}>{W("d_cancel")}</button>
            <button type="submit" className="dx-btn primary" disabled={!!busy} aria-busy={busy === "save"}>{t("lead_save", lang)}</button></footer>
        )}
      </form>
    </section>
  );
}
