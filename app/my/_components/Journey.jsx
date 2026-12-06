// app/my/_components/Journey.jsx: one property on its way to solar (lib/my/views.js journeyOf): the four stages as a rail, where it is, and the one
// thing worth doing next. From the person's own rows only; a stage is never guessed. Shown on the dashboard and on the property's own page.
import Link from "next/link";
import { propertyPath } from "../../../lib/my/paths.js";
import { discoverFor, verifyFor } from "../../../lib/my/links.js";
import { journeyOf, JOURNEY, shortPlace } from "../../../lib/my/views.js";

/** @param {{ p: object, analyses: object[], t: Function, lang: string, title?: boolean }} props   title: the property's name as the card's heading */
export default function Journey({ p, analyses, t, lang, title = true }) {
  const j = journeyOf(p, analyses);
  const action = j.next.action === "discover" ? <a className="btn btn-amber btn-sm" href={discoverFor(lang, p.id)}>{t("jn_act_discover")}</a>
    : j.next.action === "verify" ? <a className="btn btn-amber btn-sm" href={verifyFor(lang, p.id)}>{t("jn_act_verify")}</a>
    : title ? <Link className="btn btn-amber btn-sm" href={propertyPath(p.id)}>{t("jn_act_property")}</Link> : null;
  const head = `jn-${p.id}`;
  return (
    <article className="jn" aria-labelledby={head}>
      <header className="jn-top">
        {title ? <h3 className="h3" id={head}><Link href={propertyPath(p.id)}>{p.name}</Link></h3> : <h2 className="h3" id={head}>{t("pd_now_h")}</h2>}
        {title && p.location_text ? <p className="fine">{shortPlace(p.location_text)}</p> : null}
      </header>
      <ol className="jn-rail" aria-label={t("jn_label")}>
        {JOURNEY.map((s, i) => (
          <li key={s} className={i < j.index ? "done" : i === j.index ? "on" : undefined} aria-current={i === j.index ? "step" : undefined}>{t("jn_" + s)}</li>
        ))}
      </ol>
      <p className="jn-next"><b>{t("next_h")}:</b> {t(j.next.key, j.next.params)}</p>
      <div className="row">
        {action}
        <span className="fine">{t("jn_counts", { v: j.offers, d: j.estimates })}</span>
      </div>
    </article>
  );
}
