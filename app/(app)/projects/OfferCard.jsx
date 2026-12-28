"use client";
// app/(app)/projects/OfferCard.jsx — one offer on the Oferte page, short: the client, the price and the system, what the client
// did with it, and buttons only where it is the installer's turn, the next step in green. Everything else is a press away
// (OfferPanel.jsx); the whole card opens it, or ticks it while several are being chosen.
import Link from "next/link";
import { Clock, Ellipsis, Eye, EyeOff, FileX, MessageCircle, Pencil, Phone, PhoneForwarded, PhoneIncoming, Send, Signature, UserX } from "lucide-react";
import Avatar from "../../../lib/Avatar.jsx";
import { oft } from "../../../lib/offersText.js";
import { lct } from "../../../lib/contactText.js";
import { rich } from "../../../components/side/Parts.jsx";

const ICON = { live: Eye, hot: Eye, wait: Eye, quiet: Eye, unread: EyeOff, fresh: Send, draft: Pencil, call: PhoneForwarded, again: PhoneForwarded, asked: PhoneIncoming, no: UserX, won: Signature, lost: FileX };

/** The roof the installer drew, small; the initials when there is none. */
export function Tile({ o, size = 40 }) {
  if (!o.roof) return <Avatar name={o.title} size={size} />;
  const h = Math.round(o.roof.half * 11.5) / 10;
  return (
    <svg className="oc-roof" width={size} height={size} viewBox={`${-h} ${-h} ${2 * h} ${2 * h}`} aria-hidden="true"><path className="ring" d={o.roof.ring} /><path className="pv" d={o.roof.panels} /></svg>
  );
}

/** What the client did with it, in one line. */
function Line({ o }) {
  const Icon = (o.kind === "call" || o.kind === "again") && !o.tel ? Clock : ICON[o.kind];
  return <p className={"of-line k-" + o.kind}><Icon size={16} aria-hidden="true" /><span>{rich(o.li)}</span></p>;
}

const By = ({ o, lang }) => (o.owner ? <span className="of-by" title={oft("by", lang, { who: o.owner.name })}><span className="sr">{oft("by", lang, { who: o.owner.name })}</span><i aria-hidden="true">{o.owner.ini}</i></span> : null);

/** The next step in green and one more way beside it. */
function Buttons({ o, lang, acts }) {
  const C = (key) => lct(key, lang), W = (key) => oft(key, lang);
  const send = (cls = "") => (o.ready ? <button type="button" className={"dx-btn " + cls} onClick={() => acts.ask(o, "send")}><Send size={16} aria-hidden="true" />{W(o.stage === "draft" ? "b_send" : o.over ? "b_renew" : "b_resend")}</button> : null);
  const call = (cls = "") => (o.tel ? <a className={"dx-btn " + cls} href={`tel:${o.tel}`} onClick={() => acts.reached(o, "talked")}><Phone size={16} aria-hidden="true" />{C("b_call")}</a> : null);
  const edit = (cls = "") => <Link className={"dx-btn " + cls} href={`/projects/${o.id}`}><Pencil size={16} aria-hidden="true" />{W("b_finish")}</Link>;
  const chat = acts.chat(o);
  if (o.stage === "draft") return o.kind === "call" && o.tel ? <>{call("primary")}{edit()}</> : <>{edit("primary")}{send()}</>;
  if (o.kind === "unread" || !o.tel) return <>{send("primary")}{call()}</>;
  if (o.kind === "quiet" || !chat) return <>{call("primary")}{send()}</>;
  return <>{call("primary")}<a className="dx-btn" href={chat.wa} target="_blank" rel="noopener noreferrer" onClick={() => acts.reached(o, "wrote")}><MessageCircle size={16} aria-hidden="true" />WhatsApp</a></>;
}

/** @param {{ o: object, on: boolean, lang: string, acts: object, onOpen: (id: string) => void, picked?: boolean|null, onPick: (id: string) => void }} p  picked: null when nothing is being chosen */
export default function OfferCard({ o, on, lang, acts, onOpen, picked = null, onPick }) {
  const choosing = picked !== null, C = (key, vars) => lct(key, lang, vars);
  const press = (e) => { if (e.target.closest("a, button, label, .mm")) return; if (choosing) onPick(o.id); else onOpen(o.id); };
  return (
    <li>
      <article className={`cc oc k-${o.kind}${o.now ? " now" : ""}${on || picked ? " on" : ""}${choosing ? " choosing" : ""}`} data-id={o.id} onClick={press}>
        <div className="cc-top">
          {choosing ? <label className="oc-tick"><input type="checkbox" checked={picked} onChange={() => onPick(o.id)} aria-label={oft("tick", lang, { name: o.title })} /></label> : <Tile o={o} />}
          <div>
            <h3><button type="button" onClick={() => (choosing ? onPick(o.id) : onOpen(o.id))}><span>{o.title}</span></button>{o.market ? <small className="oc-market">{o.market}</small> : null}</h3>
            {o.sub ? <p>{o.sub}</p> : null}
          </div>
          <div className="oc-sum">{o.price ? <b>{o.price}</b> : null}<small>{o.sys}</small></div>
        </div>
        <div className="oc-mid"><Line o={o} />{o.now && !choosing ? null : <By o={o} lang={lang} />}</div>
        {o.now && !choosing ? (
          <div className="cc-acts">
            <Buttons o={o} lang={lang} acts={acts} />
            <By o={o} lang={lang} />
            <button type="button" className="dx-btn cc-dots" aria-label={C("more_about", { name: o.title })} title={C("more")} onClick={() => onOpen(o.id)}><Ellipsis size={17} aria-hidden="true" /></button>
          </div>
        ) : null}
      </article>
    </li>
  );
}
