"use client";
// app/(app)/leads/ContactCard.jsx — one contact on the Contacte page, short: who, from where, how long they have waited, one line
// that says what it is about, the next step in green and one more way beside it. Everything else is a press away
// (ContactPanel.jsx); the whole card opens it.
import { Ellipsis, FileText, Flame, Mail, MessageCircle, Phone, Send } from "lucide-react";
import Link from "next/link";
import Avatar from "../../../lib/Avatar.jsx";
import MoreMenu from "../../../components/MoreMenu.jsx";
import { CHANNEL_DOT } from "../../../lib/leadChannels.js";
import { lct } from "../../../lib/contactText.js";
import { t } from "../../../lib/i18n.js";

export const Hot = ({ c, lang }) => (c.hot ? <span className="ct-fire"><Flame size={14} aria-hidden="true" />{t("hot", lang)}</span> : null);
export const Source = ({ c }) => <span className="ct-src" style={{ "--c": CHANNEL_DOT[c.channel] }}>{c.src}</span>;

/** The ways to confirm a visit to the client, with the message already written. */
export function confirmWays(c, lang, copy) {
  const text = encodeURIComponent(c.visit.msg);
  return [
    c.wa && { label: "WhatsApp", href: `https://wa.me/${c.wa}?text=${text}`, blank: true },
    c.wa && { label: "Viber", href: `viber://forward?text=${text}` },
    c.mail && { label: lct("b_mailto", lang), href: `mailto:${c.mail}?body=${text}` },
    { label: lct("b_copy", lang), onClick: () => copy(c.visit.msg) },
  ];
}

export default function ContactCard({ c, on, lang, acts, onOpen }) {
  const W = (key, vars) => lct(key, lang, vars);
  const call = (cls = "") => (c.tel ? <a className={"dx-btn " + cls} href={`tel:${c.tel}`} onClick={() => acts.reached(c, "talked")}><Phone size={16} aria-hidden="true" />{W("b_call")}</a>
    : c.mail ? <a className={"dx-btn " + cls} href={`mailto:${c.mail}`} onClick={() => acts.reached(c, "wrote")}><Mail size={16} aria-hidden="true" />{W("b_write")}</a> : null);
  const wa = c.wa ? <a className="dx-btn" href={`https://wa.me/${c.wa}`} target="_blank" rel="noopener noreferrer" onClick={() => acts.reached(c, "wrote")}><MessageCircle size={16} aria-hidden="true" />WhatsApp</a> : null;
  const making = acts.busy === "offer" + c.id;
  const buttons = c.kind === "visited" ? <><button type="button" className="dx-btn primary" disabled={!!acts.busy} aria-busy={making} onClick={() => acts.offer(c)}><FileText size={16} aria-hidden="true" />{t("lead_make_quote", lang)}</button>{call()}</>
    : c.kind === "offer" ? <>{c.offer ? <Link className="dx-btn" href={c.offer}><FileText size={16} aria-hidden="true" />{W("b_open")}</Link> : null}{call()}</>
    : c.kind === "visit" ? <><MoreMenu label={W("b_confirm")} items={confirmWays(c, lang, acts.copy)} trigger={{ className: "dx-btn", children: <><Send size={16} aria-hidden="true" />{W("b_confirm")}</> }} />{call()}</>
    : <>{call(c.now ? "primary" : "")}{wa}</>;
  return (
    <li>
      <article className={`cc k-${c.kind}${c.now ? " now" : ""}${on ? " on" : ""}`} data-id={c.id} onClick={(e) => { if (!e.target.closest("a, button, .mm")) onOpen(c.id); }}>
        <div className="cc-top">
          <Avatar name={c.name} size={40} />
          <div>
            <h3><button type="button" onClick={() => onOpen(c.id)}>{c.name}</button><Hot c={c} lang={lang} /></h3>
            <p><Source c={c} />{c.phone ? <span>{c.phone}</span> : null}</p>
          </div>
          {c.wait ? <span className={"cc-wait " + c.tier}>{c.wait}</span> : null}
        </div>
        <p className="cc-line"><b>{c.tag}</b> {c.more}</p>
        <div className="cc-acts">
          {buttons}
          <button type="button" className="dx-btn cc-dots" aria-label={W("more_about", { name: c.name })} title={W("more")} onClick={() => onOpen(c.id)}><Ellipsis size={17} aria-hidden="true" /></button>
        </div>
      </article>
    </li>
  );
}
