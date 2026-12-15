// app/my/analyses/[id]/page.jsx: one saved analysis, as it was saved. A Discover result is drawn from its row; a Verify result is shown by the same code that
// showed it the first time (app/_verify/results.js, bundled as viewer.js), with its evidence chains, assumptions, limitations, missing information and
// the questions for the installer. The result is never recomputed here, whatever has changed since: to look again with today's data the person starts
// a new analysis, which is saved as a new one. Someone else's id finds nothing (row level security), like an id that does not exist.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMy, myContext } from "../../../../lib/my/server.js";
import { tFor, pick } from "../../../../lib/my/copy.js";
import { cleanId, analysisPath, propertyPath, PATHS } from "../../../../lib/my/paths.js";
import { discoverFor, verifyFor } from "../../../../lib/my/links.js";
import { verifyStrings } from "../../../../lib/my/verifyStrings.js";
import { analysisTitle, fmtDate, safeJson, methodLine } from "../../../../lib/my/views.js";
import { assessmentOf } from "../../../../lib/my/snapshots.js";
import * as repo from "../../../../lib/my/repo.js";
import { reportEnabled } from "../../../../lib/offerReportRoute.js";
import { REPORT_PAGE_CODES } from "../../../../lib/my/savedReport.js";
import Shell from "../../_components/Shell.jsx";
import Icon from "../../_components/Icon.jsx";
import AnalysisMeta from "../../_components/AnalysisMeta.jsx";
import DiscoverView from "../../_components/DiscoverView.jsx";
import ViewerLoader from "../../_components/ViewerLoader.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("nav_analyses") + " | VoltMira" };
}

export default async function AnalysisPage({ params, searchParams }) {
  const id = cleanId((await params).id);
  // the report link came back here because the report could not be made (lib/my/savedReport.js): say why
  const sp = (await searchParams) || {};
  const reportErr = REPORT_PAGE_CODES.includes(sp.report) ? sp.report : null;
  if (!id) notFound();
  const ctx = await requireMy(analysisPath(id));
  const { lang, db } = ctx;
  const got = await repo.getAnalysis(db, id);
  if (!got.ok) notFound();
  const row = got.row;
  const t = tFor(lang);
  const choices = await repo.propertyChoices(db);
  const props = choices.ok ? choices.rows : [];
  const linked = props.find((p) => p.id === row.property_id);
  const title = analysisTitle({ ...row, title: null }, t, lang);
  const isVerify = row.kind === "verify";
  const view = isVerify ? assessmentOf(row) : null;

  return (
    <Shell ctx={ctx} t={t} active="analyses">
      {/* the stylesheets of the page the result came from (the sheet and its offer label), so the saved result looks as it did (static files shared with /verify) */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      {isVerify ? <link rel="stylesheet" href="/verify/label.css?v=3" precedence="default" /> : null}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      {isVerify ? <link rel="stylesheet" href="/verify/verify.css?v=14" precedence="default" /> : null}
      <div className="ad-head">
        <div className="tags">
          <span className="chip chip-green">{t("kind_" + row.kind)}</span>
          {linked ? <Link className="chip chip-line" href={propertyPath(linked.id)}>{linked.name}</Link> : <span className="chip chip-line">{t("an_no_property")}</span>}
        </div>
        <h1 className="h1">{row.title || title}</h1>
        <p className="fine">{t("an_saved_on", { date: fmtDate(row.created_at, lang) })}. {t("ad_method", { v: methodLine(row.method_version, t) })}.</p>
        <p className="frozen"><Icon name="frozen" />{t("ad_frozen")}</p>
        {/* the offer report of this saved check, as it was saved (lib/my/savedReport.js); shown only where the report is switched on */}
        {isVerify && reportEnabled() ? (
          <div className="row no-print">
            <a className="btn btn-ghost" href={`/api/my/analyses/${id}/report?lang=${lang}`}><Icon name="reports" />{t("ad_report")}</a>
            <span className="fine">{t("ad_report_note")}</span>
            {reportErr ? <p className="msg" role="alert">{t("ad_report_er_" + reportErr)}</p> : null}
          </div>
        ) : null}
      </div>

      <div className="stack-lg">
        <AnalysisMeta copy={pick(lang, "ad_*", "an_no_property", "fe_invalid", "err_*", "save", "delete", "cancel", "working")} id={id} title={row.title || ""} titlePlaceholder={title} propertyId={row.property_id || ""} properties={props.map((p) => ({ id: p.id, name: p.name }))} />

        {isVerify ? (
          <>
            <div className="viewer-wrap"><div id="vm-viewer" /></div>
            <noscript><p className="note note-warn">{t("ad_needs_js")}</p></noscript>
            {/* data, not code: an inert <template> the viewer reads with JSON.parse; every character that could end it is escaped (safeJson) */}
            <template id="vm-analysis" dangerouslySetInnerHTML={{ __html: safeJson({ lang, strings: verifyStrings(lang), assessment: view.assessment, notices: view.notices }) }} />
            <ViewerLoader src="/verify/vendor/viewer.js" />
          </>
        ) : <DiscoverView row={row} t={t} lang={lang} />}

        <section className="card stack no-print" aria-labelledby="again-h">
          <h2 className="h3" id="again-h">{t("ad_again")}</h2>
          <p className="fine">{t("ad_again_note")}</p>
          <div className="row">
            <a className="btn btn-amber" href={isVerify ? verifyFor(lang, row.property_id) : discoverFor(lang, row.property_id)}>{t("ad_again")}</a>
            {linked ? <Link className="btn btn-ghost" href={propertyPath(linked.id)}>{t("ad_view_property")}</Link> : null}
            <Link className="btn btn-ghost" href={PATHS.analyses}>{t("back")}</Link>
          </div>
        </section>
      </div>
    </Shell>
  );
}
