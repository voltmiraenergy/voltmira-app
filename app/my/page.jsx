// app/my/page.jsx: the dashboard, "My VoltMira". Where each property stands on its way to solar (exploring, one offer checked, offers being
// compared, panels in place) with the one next step for it, and beside them the label of the last offer the person checked: the same label the
// offer check, the homepage and the PDF report draw. Every line is read from the person's own rows under row level security; nothing here is
// invented, estimated or sample data, and a stage is never guessed (lib/my/views.js journeyOf). With nothing saved yet it says so and points at
// the two things worth doing: Discover and Verify.
import Link from "next/link";
import { requireMy, myContext } from "../../lib/my/server.js";
import { tFor } from "../../lib/my/copy.js";
import { PATHS, analysisPath } from "../../lib/my/paths.js";
import { discoverFor, verifyFor } from "../../lib/my/links.js";
import { activityFeed, analysisTitle, fmtDate, fmtDay, fmtMonth, fmtNum, fmtPrice } from "../../lib/my/views.js";
import { propertyPath } from "../../lib/my/paths.js";
import { reminderKey } from "../../lib/my/home.js";
import { dashboardHome } from "../../lib/my/homeData.js";
import { assessmentOf } from "../../lib/my/snapshots.js";
import * as repo from "../../lib/my/repo.js";
import Shell, { PageHead } from "./_components/Shell.jsx";
import OfferLabel from "./_components/OfferLabel.jsx";
import Journey from "./_components/Journey.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("dash_meta") };
}

export default async function Dashboard() {
  const ctx = await requireMy(PATHS.home);
  const { lang, db } = ctx;
  const t = tFor(lang);
  const [counts, props, all, unlinked, home] = await Promise.all([
    repo.counts(db), repo.listProperties(db, { from: 0, to: 3, order: "updated_at" }), repo.listAnalyses(db, { from: 0, to: 199 }), repo.countUnlinked(db), dashboardHome(db, lang),
  ]);

  if (!counts.ok) {
    return (
      <Shell ctx={ctx} t={t} active="home">
        <PageHead eyebrow="My VoltMira" title={t("dash_welcome")} />
        <div className="note note-warn" role="alert">{t("err_unavailable")}</div>
      </Shell>
    );
  }

  const analyses = all.ok ? all.rows : [];
  const properties = props.ok ? props.rows : [];
  // the label of the last offer checked: the saved assessment, exactly as it was computed
  const lastOffer = analyses.find((a) => a.kind === "verify") || null;
  const full = lastOffer ? await repo.getAnalysis(db, lastOffer.id) : null;
  const lastAssessment = full && full.ok && full.row ? assessmentOf(full.row).assessment : null;
  const feed = activityFeed({ analyses: analyses.slice(0, 6), properties }, t, lang);
  const nothing = counts.properties === 0 && counts.analyses === 0;

  return (
    <Shell ctx={ctx} t={t} active="home">
      {/* the offer label's look, shared with the offer check (a static file) */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      {lastAssessment ? <link rel="stylesheet" href="/verify/label.css?v=3" precedence="default" /> : null}
      <PageHead eyebrow="My VoltMira" title={t("dash_welcome")} lead={t("dash_welcome_sub")} />

      {nothing ? (
        <section className="hero-empty" aria-labelledby="empty-h">
          <h2 className="h2" id="empty-h">{t("dash_empty_h")}</h2>
          <p>{t("dash_empty_p")}</p>
          <div className="row">
            <a className="btn btn-amber btn-lg" href={discoverFor(lang)}>{t("act_discover")}</a>
            <a className="btn btn-lg btn-light" href={verifyFor(lang)}>{t("act_verify")}</a>
          </div>
        </section>
      ) : (
        <div className="dash">
          <section className="dash-now" aria-labelledby="now-h">
            <div className="sec-h">
              <h2 className="h2" id="now-h">{t("dash_now_h")}</h2>
              {counts.properties > properties.length ? <Link className="link" href={PATHS.properties}>{t("dash_now_all")}</Link> : null}
            </div>
            {properties.length ? properties.map((p) => <Journey key={p.id} p={p} analyses={analyses} t={t} lang={lang} />) : (
              <div className="jn">
                <p className="jn-next">{t("next_add_property")}</p>
                <div className="row"><Link className="btn btn-amber btn-sm" href={PATHS.newProperty}>{t("pr_add")}</Link></div>
              </div>
            )}
            {unlinked.ok && unlinked.count > 0 ? (
              <p className="fine">{t("next_unlinked", { n: unlinked.count })} <Link className="link" href={PATHS.analyses}>{t("nav_analyses")}</Link></p>
            ) : null}
          </section>

          <aside className="dash-side">
            {lastAssessment ? (
              <section className="dash-label" aria-labelledby="lbl-h">
                <h2 className="h3" id="lbl-h">{t("dash_label_h")}</h2>
                <OfferLabel assessment={lastAssessment} lang={lang} mini />
                <p className="fine">{t("dash_label_note")}</p>
                <Link className="btn btn-ghost btn-sm" href={analysisPath(lastOffer.id)}>{t("dash_label_open")}</Link>
              </section>
            ) : null}
            {/* coming up: warranties ending and services due from the home files, questions still open with an installer, the last bill (lib/my/homeData.js) */}
            {!home.off ? (
              <section className="card" aria-labelledby="cu-h">
                <h2 className="h3" id="cu-h">{t("cu_h")}</h2>
                {home.due.length || home.open.length || home.bill ? (
                  <ul className="act">
                    {home.due.map((r) => {
                      const it = home.items.find((i) => i.id === r.itemId) || {};
                      return <li key={`${r.itemId}-${r.what}`}><Link href={propertyPath(r.propertyId)}>{[t("hf_kind_" + r.kind), it.maker].filter(Boolean).join(", ")}: {t(reminderKey(r), { date: fmtDay(r.date, lang) })}</Link></li>;
                    })}
                    {home.open.map((a) => <li key={a.id}><Link href={analysisPath(a.id)}>{t("cu_questions", { n: a.n })}</Link><time>{analysisTitle(a, t, lang)}, {fmtDate(a.created_at, lang)}</time></li>)}
                    {home.bill ? <li><Link href={propertyPath(home.bill.property_id)}>{t("cu_bill", { month: fmtMonth(home.bill.month, lang), kwh: fmtNum(home.bill.kwh, lang), amount: `${fmtPrice(home.bill.amount, lang)} ${home.bill.currency}` })}</Link></li> : null}
                  </ul>
                ) : <p className="muted">{t("cu_none")}</p>}
              </section>
            ) : null}
            <section className="card" aria-labelledby="recent-h">
              <h2 className="h3" id="recent-h">{t("dash_recent_h")}</h2>
              {feed.length ? (
                <ul className="act">
                  {feed.map((i, n) => <li key={n}><Link href={i.href}>{i.text}</Link><time>{i.date}</time></li>)}
                </ul>
              ) : <p className="muted">{t("dash_recent_none")}</p>}
            </section>
          </aside>
        </div>
      )}
    </Shell>
  );
}
