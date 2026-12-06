// app/my/properties/page.jsx: "My properties": the homes, businesses, farms and commercial buildings a person has added (at most 25). Each shows only
// what the person told us; a yearly figure that was not given is shown as not given, never as an estimate.
import Link from "next/link";
import { requireMy, myContext } from "../../../lib/my/server.js";
import { tFor } from "../../../lib/my/copy.js";
import { PATHS, propertyPath } from "../../../lib/my/paths.js";
import { energyUseLine } from "../../../lib/my/views.js";
import * as repo from "../../../lib/my/repo.js";
import Shell, { PageHead } from "../_components/Shell.jsx";
import Icon from "../_components/Icon.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("pr_meta") };
}

export default async function PropertiesPage() {
  const ctx = await requireMy(PATHS.properties);
  const { lang, db } = ctx;
  const t = tFor(lang);
  const [list, counts] = await Promise.all([repo.listProperties(db, { from: 0, to: 24 }), repo.analysisCounts(db)]);
  const rows = list.ok ? list.rows : [];
  return (
    <Shell ctx={ctx} t={t} active="properties">
      <PageHead eyebrow="My VoltMira" title={t("nav_properties")} lead={t("pr_sub")}>
        <div className="row"><Link className="btn btn-amber" href={PATHS.newProperty}><Icon name="plus" />{t("pr_add")}</Link></div>
      </PageHead>
      {!list.ok ? <div className="note note-warn" role="alert">{t("err_unavailable")}</div> : null}
      {list.ok && rows.length === 0 ? (
        <section className="empty">
          <Icon name="properties" className="ico ico-lg" />
          <h2 className="h2">{t("pr_empty_h")}</h2>
          <p>{t("pr_empty_p")}</p>
          <div className="row"><Link className="btn btn-amber btn-lg" href={PATHS.newProperty}>{t("pr_add")}</Link></div>
        </section>
      ) : null}
      {rows.length ? (
        <ul className="grid g3">
          {rows.map((p) => (
            <li key={p.id}>
              <Link className="card stack" href={propertyPath(p.id)} style={{ height: "100%", alignContent: "start" }}>
                <div className="tags"><span className="chip chip-green">{t("cat_" + p.category)}</span></div>
                <h2 className="h3" style={{ fontSize: "1.18rem", overflowWrap: "anywhere" }}>{p.name}</h2>
                {p.location_text ? <p className="muted" style={{ overflowWrap: "anywhere" }}>{p.location_text}</p> : null}
                <p className="fine">{energyUseLine(p, t, lang)}</p>
                <p className="fine">{t("pr_analyses_n", { n: (counts.ok && counts.counts.get(p.id)) || 0 })}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </Shell>
  );
}
