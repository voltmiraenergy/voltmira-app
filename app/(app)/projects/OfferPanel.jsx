"use client";
// app/(app)/projects/OfferPanel.jsx — one offer's page, at the side of the cards or over the whole of a phone's screen: the house
// with the drawn roof, what the client did, the ways to reach them (one amber button, the next step), what can come next, the
// offer in figures with its links, what happened to it day by day, and the client. It decides nothing: every press goes back to
// Offers.jsx. The frame is the contact's page (app/(app)/leads/ContactPanel.jsx), what both draw is in components/side/Parts.jsx.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Clock, HardHat, Link as Chain, Mail, MessageCircle, Pencil, Phone, PhoneForwarded, RotateCcw, Send, Signature, UserX, X } from "lucide-react";
import MoreMenu from "../../../components/MoreMenu.jsx";
import { Pick, Picture, Viber, rich } from "../../../components/side/Parts.jsx";
import { callbackDays } from "../../../lib/contacts.js";
import { capital, dayWhen, lct } from "../../../lib/contactText.js";
import { oft } from "../../../lib/offersText.js";
import { ct } from "../../../lib/changeText.js";
import { dt } from "../../../lib/dashText.js";
import { emptyText } from "../../../lib/emptyValue.js";
import { roofTile } from "../../../lib/roofTile.js";
import { t } from "../../../lib/i18n.js";

const read = async (url) => { const r = await fetch(url).catch(() => null); return r?.ok ? r.json().catch(() => null) : null; };

/** What happened, asked for once the offer is open; the offer's own dates stand there until the answer comes. */
function useStory(o) {
  const [lines, setLines] = useState(null);
  useEffect(() => {
    let over = false;
    read(`/api/offer-story?id=${o.id}`).then((d) => { if (d?.lines && !over) setLines(d.lines); });
    return () => { over = true; };
  }, [o.id, o.rev]);
  return lines || o.past;
}
/** The drawn roof whole, and the photograph it was drawn on; the card's small one stands there until the answer comes. */
function useRoof(o) {
  const [whole, setWhole] = useState(null);
  useEffect(() => {
    if (!o.roof) return;
    let over = false;
    read(`/api/client-map?roof=${o.id}`).then((d) => {
      const r = d?.roof, tile = r && !over ? roofTile({ sides: r.sides.map((polygon) => ({ polygon })), panels: [r.panels] }) : null;
      if (tile) setWhole({ roof: tile, z: r.z || 18 });
    });
    return () => { over = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each offer: a refreshed page brings the same roof
  }, [o.id]);
  return whole || { roof: o.roof, z: 18 };
}

export default function OfferPanel({ o, place, next, ask, pick, todayKey, lang, back, validFor, canDelete, acts, onClose, onNext, onPick }) {
  const W = (key, vars) => oft(key, lang, vars), close = lct("b_close", lang);
  const stage = <p className="ct-stage">{o.stageText}</p>, { roof, z } = useRoof(o);
  return (
    <article className="ct of" data-id={o.id} aria-label={o.title}>
      <div className="ct-bar">
        <button type="button" className="ct-back" onClick={onClose}><ChevronLeft size={20} aria-hidden="true" />{back}</button>
        {stage}
        <button type="button" className="ct-x" onClick={onClose} aria-label={close} title={close}><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="ct-roll">
        <header className="ct-hero">
          <Picture c={{ ...o, roof }} found={place} lang={lang} z={z} />
          <div className="ct-say">
            {stage}
            <h2 tabIndex={-1}>{o.title}</h2>
            <p className="ct-why">{rich(o.say)}</p>
            <div className="ct-acts"><Reach o={o} lang={lang} acts={acts} /></div>
          </div>
        </header>
        <Next o={o} ask={ask} pick={pick} todayKey={todayKey} lang={lang} validFor={validFor} acts={acts} onPick={onPick} />
        <Figures o={o} lang={lang} acts={acts} canDelete={canDelete} />
        <Story o={o} lang={lang} />
        <Client o={o} lang={lang} />
      </div>
      {next ? <footer className="ct-foot"><button type="button" className="dx-btn" onClick={() => onNext(next.id)}><span>{W("b_next", { name: next.title })}</span></button></footer> : null}
    </article>
  );
}

/** The next step in amber, and the other ways to the client beside it. */
function Reach({ o, lang, acts }) {
  const W = (key) => oft(key, lang), off = !!acts.busy;
  const cls = (go) => "ct-b" + (go ? " go" : "");
  const call = (go) => (o.tel ? <a className={cls(go)} href={`tel:${o.tel}`} onClick={() => acts.reached(o, "talked")}><Phone size={17} aria-hidden="true" />{lct("b_call", lang)} <span>{o.phone}</span></a> : null);
  const send = (go) => (o.ready ? <button type="button" className={cls(go)} data-act="send" onClick={() => acts.ask(o, "send")}><Send size={17} aria-hidden="true" />{W(o.stage === "draft" ? "b_send_to" : o.over ? "b_renew" : "b_resend")}</button> : null);
  const edit = (go) => <Link className={cls(go)} href={`/projects/${o.id}`}><Pencil size={17} aria-hidden="true" />{dt("finish_offer", lang)}</Link>;
  const chat = acts.chat(o), wrote = () => acts.reached(o, "wrote");
  const chats = chat ? <><a className="ct-b" href={chat.wa} target="_blank" rel="noopener noreferrer" onClick={wrote}><MessageCircle size={17} aria-hidden="true" />WhatsApp</a><a className="ct-b" href={chat.viber} onClick={wrote}><Viber />Viber</a></> : null;

  if (o.stage === "won") return <><Link className="ct-b" href={`/projects/${o.id}#workflow`}><HardHat size={17} aria-hidden="true" />{dt("open_job", lang)}</Link>{call()}</>;
  if (o.stage === "lost") return <><button type="button" className="ct-b" disabled={off} aria-busy={acts.busy === "reopen"} onClick={() => acts.change(o, "reopen")}><RotateCcw size={17} aria-hidden="true" />{W("b_reopen")}</button>{call()}</>;
  if (o.stage === "draft") return o.kind === "call" && o.tel ? <>{call(true)}{edit()}{send()}</> : <>{edit(true)}{send()}{call()}</>;
  if (!o.tel) return send(o.now);
  if (o.kind === "unread") return <>{send(true)}{call()}</>;
  return <>{call(o.now)}{o.kind === "quiet" || !chats ? send() : chats}</>;
}

const WAYS = [["whatsapp", MessageCircle, () => "WhatsApp"], ["viber", Viber, () => "Viber"], ["email", Mail, (l) => lct("b_mailto", l)], ["link", Chain, (l) => ct("copy", l)]];

/** What can come next. Sending takes the section over, and after a call the same buttons answer the question. */
function Next({ o, ask, pick, todayKey, lang, validFor, acts, onPick }) {
  const W = (key, vars) => oft(key, lang, vars), C = (key, vars) => lct(key, lang, vars), box = useRef(null), off = !!acts.busy;
  // what was opened comes into view by itself, with the keyboard on its first button; not after a call, when nobody is looking
  useEffect(() => {
    if (!pick && !ask) return;
    box.current?.scrollIntoView({ block: "nearest" });
    if (pick || ask === "send" || ask === "later") box.current?.querySelector(pick || ask === "later" ? ".ct-pick button" : ".ct-n")?.focus({ preventScroll: true });
  }, [pick, ask]);
  const days = (title, clear) => <Pick key={title} title={title} slots={callbackDays(todayKey).map((k) => [k, capital(dayWhen(k, todayKey, lang))])} todayKey={todayKey} lang={lang} busy={off} onPick={(day) => acts.plan(o, day)} clear={clear} />;

  if (ask === "send") {
    return (
      <section className="ct-next of-ask" ref={box}>
        <h3 id="of-how">{W(o.stage === "draft" ? "q_send" : "q_resend")}</h3>
        <p>{o.stage === "draft" ? W("p_send") : o.over ? W("p_renew", { dur: validFor }) : W("p_same")}</p>
        <div className="ct-row" role="group" aria-labelledby="of-how">
          {WAYS.map(([via, Icon, label]) => {
            const href = acts.direct(o, via), inner = <><Icon size={18} aria-hidden="true" /><span>{label(lang)}</span></>;
            return href ? <a key={via} className="ct-n" href={href} {...(via === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : {})} onClick={() => acts.ask(o, "later")}>{inner}</a>
              : <button key={via} type="button" className="ct-n" disabled={off} aria-busy={acts.busy === "send" + via} onClick={() => acts.send(o, via)}>{inner}</button>;
          })}
        </div>
        <button type="button" className="ct-link" onClick={() => acts.ask(o, null)}>{W("go_back")}</button>
      </section>
    );
  }
  if (ask === "later") return <section className="ct-next asks of-later" ref={box}>{days(W("q_back"), [W("not_now"), () => acts.ask(o, null)])}</section>;
  if (o.stage !== "sent" && o.stage !== "draft") return null;
  const b = (Icon, label, on, extra = {}) => <button type="button" className={"ct-n" + (extra["aria-expanded"] ? " on" : "")} disabled={off} onClick={on} {...extra}><Icon size={18} aria-hidden="true" /><span>{label}</span></button>;
  const again = b(o.tel ? PhoneForwarded : Clock, o.tel ? C("n_call") : W("n_back"), () => onPick(!pick), { "aria-expanded": pick, "data-act": "again" });
  const no = b(UserX, C("n_no"), () => acts.change(o, "lost"), { "aria-busy": acts.busy === "lost", "data-quiet": "" });
  return (
    <section className={"ct-next" + (ask ? " asks" : "")} ref={box}>
      <h3>{C(ask === "wrote" ? "n_wrote" : ask ? "n_called" : "n_title")}</h3>
      <div className="ct-row">
        {o.stage === "draft" ? <>{again}{no}</> : (
          <>
            {b(Signature, W("n_signed"), () => acts.change(o, "won"), { "aria-busy": acts.busy === "won" })}
            {again}
            <Link className="ct-n" href={`/projects/${o.id}`}><Pencil size={18} aria-hidden="true" /><span>{W("n_edit")}</span></Link>
            {no}
          </>
        )}
      </div>
      {pick ? days(o.tel ? C("p_call") : W("q_back"), o.plan ? [C("p_call_x"), () => acts.plan(o, null)] : null) : null}
    </section>
  );
}

/** The offer in figures, and its links: as the client sees it, the link itself, the PDF, and the rarer things in a menu. */
function Figures({ o, lang, acts, canDelete }) {
  const c = (key) => ct(key, lang), off = !!acts.busy;
  return (
    <section className="ct-wants of-off">
      <h3>{oft("f_title", lang)}</h3>
      <dl>{o.facts.map(([k, v, s]) => <div key={k}><dt>{k}</dt><dd>{v}{s ? <small>{s}</small> : null}</dd></div>)}</dl>
      <div className="of-links">
        {o.ready ? <button type="button" className="dx-btn" disabled={off} onClick={() => acts.view(o)}>{oft("l_view", lang)}</button> : null}
        {o.code && !o.over && (o.stage === "sent" || o.stage === "won") ? <button type="button" className="dx-btn" onClick={() => acts.copy(o)}>{c("copy")}</button> : null}
        {o.ready ? <button type="button" className="dx-btn" disabled={off} aria-busy={acts.busy === "pdf"} onClick={() => acts.pdf(o)}>PDF</button> : null}
        <MoreMenu label={c("menu")} text={o.ready ? null : t("nav_more", lang)} disabled={off} items={[
          (o.stage === "draft" || o.stage === "lost") && { label: c("won_yes"), onClick: () => acts.change(o, "won") },
          o.stage === "won" && { label: c("lost_yes"), onClick: () => acts.change(o, "lost") },
          o.stage === "won" && !o.online && { label: c("reopen"), onClick: () => acts.change(o, "reopen") },
          { label: c("dup"), onClick: () => acts.duplicate(o) },
          canDelete && { label: c("del"), danger: true, onClick: () => acts.change(o, "delete") },
        ]} />
      </div>
    </section>
  );
}

function Story({ o, lang }) {
  const lines = useStory(o);
  return (
    <section className="of-story">
      <h3>{oft("h_title", lang)}</h3>
      {o.spent ? <p>{o.spent}</p> : null}
      <ol>{lines.map((l, i) => <li key={l.when + l.text + i}><time>{l.when}</time><span>{l.text}</span></li>)}</ol>
    </section>
  );
}

function Client({ o, lang }) {
  const none = <i>{emptyText(lang)}</i>, row = (k, v) => <div><dt>{k}</dt><dd>{v || none}</dd></div>;
  return (
    <section className="ct-info">
      <header><h3>{oft("c_title", lang)}</h3>{o.contact ? <Link className="ct-link" href={"/leads#" + o.contact}>{dt("mp_open_lead", lang)}</Link> : null}</header>
      <dl>
        {row(t("lead_field_name", lang), o.client)}
        {row(t("lead_field_phone", lang), o.phone)}
        {o.mail ? row(lct("d_mail", lang), <a className="ct-link" href={`mailto:${o.mail}`}>{o.mail}</a>) : null}
        {row(lct("d_addr", lang), o.addr)}
        {o.note ? row(lct("w_note", lang), <span className="of-note">{o.note}</span>) : null}
        {o.owner ? row(oft("c_by", lang), o.owner.name) : null}
      </dl>
    </section>
  );
}
