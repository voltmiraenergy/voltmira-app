"use client";
// app/(app)/dashboard/map/ClientCard.jsx — the client opened on the map, beside their own roof: what waits and why, with the
// buttons that move it on (the same as in the dashboard's to-do list, ../actions.jsx), who to talk to, four facts, and the
// job's seven steps or the contact's own words. One amber button, and only when something waits for the installer.
//
// The bar on top says how sure the place is, and leads to where it can be put right. It is not there when the house itself
// was marked: the roof beside the card says it.
import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { dt } from "../../../../lib/dashText.js";
import { ActionButton, Said } from "../actions.jsx";
import { whole } from "../whole.jsx";

/** "**bold** plain" as React nodes. Only the dictionaries write these marks. */
const rich = (s) => String(s).split("**").map((part, i) => (i % 2 ? <b key={i}>{whole(part)}</b> : <span key={i}>{whole(part)}</span>));

/** What the card says about one client; written once more, whole, when another one opens. */
function Client({ c, acts, labels, lang }) {
  const D = (key, vars) => dt(key, lang, vars);
  const waits = c.waits, m = { key: c.key, title: c.full };
  const list = (waits ? c.move.actions : c.talk).filter((a) => a?.label);
  // the way into the offer, the job or the contact is always there, once
  const actions = list.some((a) => a.type === "link" && a.href === c.open.href) ? list : [...list, c.open];
  const said = acts.said?.key === c.key ? acts.said : null;
  const place = !c.at ? "mp_nowhere" : c.how === "pin" ? "" : "mp_" + c.how;
  return (
    <>
      <div className="cm-hero">
        {place && <p className="cm-where"><span>{D(place)}</span>{c.fix && <Link href={c.fix.href}>{c.fix.label}</Link>}</p>}
        <div className="cm-say">
          {c.stage && <p className="cm-stage-l">{c.stage}</p>}
          <h2 tabIndex={-1}>{c.full}</h2>
          <p className="cm-why">{waits ? rich(c.move.reason) : c.calm}</p>
          {waits && c.move.note && c.move.note !== c.wrote && <p className="cm-note">{c.move.note}</p>}
          <div className="cm-acts">
            {actions.map((a, i) => (
              <ActionButton key={a.type + a.label} a={a} m={m} acts={acts} labels={labels} primary={waits && i === 0 && a.type !== "won"} base="cm-do" size={16} />
            ))}
          </div>
          {said && <Said said={said} labels={labels} lang={lang} />}
          {c.who && <p className="cm-who">{c.who}</p>}
        </div>
      </div>
      <dl className="cm-facts">
        {c.facts.map((f) => <div key={f.l}><dt>{f.l}</dt><dd>{f.v}{f.s && <small>{f.s}</small>}</dd></div>)}
      </dl>
      {c.steps && (
        <section className="cm-more-of">
          <h3>{D("mp_steps_h")}</h3>
          <ol className="cm-steps">
            {c.steps.map((s) => <li key={s.id} className={s.state} aria-current={s.state === "current" ? "step" : undefined}><b>{s.label}</b>{s.note && <small>{s.note}</small>}</li>)}
          </ol>
        </section>
      )}
      {c.wrote && (
        <section className="cm-more-of">
          <h3>{D("mp_wrote_h")}</h3>
          <p className="cm-wrote">{c.wrote}</p>
        </section>
      )}
    </>
  );
}

/**
 * @param {{ c: object|null, acts: object, labels: object, lang: string, next: (() => void)|null, onLeave: (c: object) => void, onClose: () => void }} p
 *   `c`: a client as clients.js writes it, with `waits`; null closes the card, which keeps its words while it slides away
 */
export default function ClientCard({ c, acts, labels, lang, next, onLeave, onClose }) {
  const D = (key, vars) => dt(key, lang, vars);
  const [last, setLast] = useState(c);
  if (c && c !== last) setLast(c);
  const x = c || last;
  return (
    <aside className={"cm-card" + (c ? " open" : "")} aria-label={x?.full} inert={!c}>
      {x && (
        <>
          <button type="button" className="cm-x" aria-label={D("mp_close")} title={D("mp_close")} onClick={onClose}><X size={20} aria-hidden="true" /></button>
          <div className="cm-slot" key={x.key}><Client c={x} acts={acts} labels={labels} lang={lang} /></div>
          {(x.waits || next) && (
            <footer className="cm-foot">
              {x.waits && <button type="button" className="dx-btn" onClick={() => onLeave(x)}>{D("mp_later")}</button>}
              {next && <button type="button" className="dx-btn" onClick={next}>{D("mp_next")}</button>}
            </footer>
          )}
        </>
      )}
    </aside>
  );
}
