// app/my/analyses/page.jsx: "My analyses": every result the person chose to save, newest first, twelve to a page, with a filter by kind. A saved
// analysis never changes after it is saved; the list only reads each one's summary, so it never opens the whole snapshot.
import Link from "next/link";
import { requireMy, myContext } from "../../../lib/my/server.js";
import { tFor } from "../../../lib/my/copy.js";
import { PATHS, analysisPath } from "../../../lib/my/paths.js";
import { discoverFor, verifyFor } from "../../../lib/my/links.js";
import { verifyStrings } from "../../../lib/my/verifyStrings.js";
import { analysisTitle, summaryLine, fmtDate } from "../../../lib/my/views.js";
import { cleanPage } from "../../../lib/my/validate.js";
import * as repo from "../../../lib/my/repo.js";
import Shell, { PageHead } from "../_components/Shell.jsx";
import Icon from "../_components/Icon.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("an_meta") };
}

const KINDS = ["discover", "verify"];

export default async function AnalysesPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const ctx = await requireMy(PATHS.analyses);
  const { lang, db } = ctx;
  const t = tFor(lang);
  const vt = verifyStrings(lang);
  const kind = KINDS.includes(sp.kind) ? sp.kind : null;
  const pg = cleanPage(sp.page, 12);
  const [list, choices] = await Promise.all([repo.listAnalyses(db, { from: pg.from, to: pg.to, kind }), repo.propertyChoices(db)]);
  const names = new Map((choices.ok ? choices.rows : []).map((p) => [p.id, p.name]));
  const rows = list.ok ? list.rows : [];
  const pages = list.ok ? Math.max(1, Math.ceil(list.total / pg.size)) : 1;
  const href = (k, page) => `${PATHS.analyses}?${new URLSearchParams({ ...(k ? { kind: k } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString()}`.replace(/\?$/, "");

  return (
    <Shell ctx={ctx} t={t} active="analyses">
      <PageHead eyebrow="My VoltMira" title={t("nav_analyses")} lead={t("an_sub")}>
        <div className="row">
          <a className="btn btn-amber" href={discoverFor(lang)}>{t("act_discover")}</a>
          <a className="btn btn-ghost" href={verifyFor(lang)}>{t("act_verify")}</a>
        </div>
      </PageHead>

      <nav className="filters" aria-label={t("nav_analyses")} style={{ marginBottom: 20 }}>
        <Link href={href(null, 1)} aria-current={!kind ? "page" : undefined}>{t("an_all")}</Link>
        {KINDS.map((k) => <Link key={k} href={href(k, 1)} aria-current={kind === k ? "page" : undefined}>{t("kind_" + k)}</Link>)}
      </nav>

      {!list.ok ? <div className="note note-warn" role="alert">{t("err_unavailable")}</div> : null}
      {list.ok && rows.length === 0 ? (
        <section className="empty">
          <Icon name="analyses" className="ico ico-lg" />
          <h2 className="h2">{t("an_empty_h")}</h2>
          <p>{t("an_empty_p")}</p>
          <div className="row">
            <a className="btn btn-amber btn-lg" href={discoverFor(lang)}>{t("act_discover")}</a>
            <a className="btn btn-ghost btn-lg" href={verifyFor(lang)}>{t("act_verify")}</a>
          </div>
        </section>
      ) : null}
      {rows.length ? (
        <>
          <ul className="rows">
            {rows.map((a) => (
              <li key={a.id}>
                <Link className="rowlink" href={analysisPath(a.id)}>
                  <div>
                    <div className="tags">
                      <span className="chip chip-green">{t("kind_" + a.kind)}</span>
                      <span className="chip chip-line">{a.property_id && names.get(a.property_id) ? names.get(a.property_id) : t("an_no_property")}</span>
                    </div>
                    <div className="t">{analysisTitle(a, t, lang)}</div>
                    <div className="m">{t("an_saved_on", { date: fmtDate(a.created_at, lang) })}{summaryLine(a, t, lang, vt) ? `. ${summaryLine(a, t, lang, vt)}.` : ""}</div>
                  </div>
                  <span className="go">{t("open")}<Icon name="arrow" className="ico" /></span>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <nav className="pager" aria-label={t("pager_page", { page: pg.page, pages })}>
              {pg.page > 1 ? <Link className="btn btn-ghost btn-sm" href={href(kind, pg.page - 1)}>{t("pager_prev")}</Link> : <span />}
              <span className="fine">{t("pager_page", { page: pg.page, pages })}</span>
              {pg.page < pages ? <Link className="btn btn-ghost btn-sm" href={href(kind, pg.page + 1)}>{t("pager_next")}</Link> : <span />}
            </nav>
          ) : null}
        </>
      ) : null}
    </Shell>
  );
}
