// app/my/page.jsx: the dashboard, "My VoltMira". What the person has (properties, analyses, reports), the latest analysis, what happened lately and
// what to do next. Every number and line is read from their own rows under row level security; nothing here is invented, estimated or sample data.
// With nothing saved yet it says so and points at the two things worth doing: Discover and Verify.
import Link from "next/link";
import { requireMy, myContext } from "../../lib/my/server.js";
import { tFor } from "../../lib/my/copy.js";
import { PATHS, analysisPath, propertyPath } from "../../lib/my/paths.js";
import { discoverFor, verifyFor } from "../../lib/my/links.js";
import { verifyStrings } from "../../lib/my/verifyStrings.js";
import { analysisTitle, summaryLine, activityFeed, nextStep, fmtDate } from "../../lib/my/views.js";
import * as repo from "../../lib/my/repo.js";
import Shell, { PageHead } from "./_components/Shell.jsx";
import Icon from "./_components/Icon.jsx";
import { VerifyStates, DiscoverFacts } from "./_components/AnalysisBits.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("dash_meta") };
}

export default async function Dashboard() {
  const ctx = await requireMy(PATHS.home);
  const { lang, db } = ctx;
  const t = tFor(lang);
  const vt = verifyStrings(lang);
  const [counts, latest, recentProps, recentAn, unlinked, choices] = await Promise.all([
    repo.counts(db), repo.listAnalyses(db, { from: 0, to: 0 }), repo.listProperties(db, { from: 0, to: 5, order: "updated_at" }),
    repo.listAnalyses(db, { from: 0, to: 5 }), repo.countUnlinked(db), repo.propertyChoices(db),
  ]);

  if (!counts.ok) {
    return (
      <Shell ctx={ctx} t={t} active="home">
        <PageHead eyebrow="My VoltMira" title={t("dash_welcome")} />
        <div className="note note-warn" role="alert">{t("err_unavailable")}</div>
      </Shell>
    );
  }

  const last = latest.ok && latest.rows[0] ? latest.rows[0] : null;
  const names = new Map((choices.ok ? choices.rows : []).map((p) => [p.id, p.name]));
  const feed = activityFeed({ analyses: recentAn.ok ? recentAn.rows : [], properties: recentProps.ok ? recentProps.rows : [] }, t, lang);
  const next = nextStep({ properties: counts.properties, analyses: counts.analyses, unlinked: unlinked.ok ? unlinked.count : 0 });
  const nothing = counts.properties === 0 && counts.analyses === 0;

  return (
    <Shell ctx={ctx} t={t} active="home">
      <PageHead eyebrow="My VoltMira" title={t("dash_welcome")} lead={t("dash_welcome_sub")} />

      {nothing ? (
        <section className="hero-empty" aria-labelledby="empty-h" style={{ marginBottom: "clamp(24px,4vw,40px)" }}>
          <h2 className="h2" id="empty-h">{t("dash_empty_h")}</h2>
          <p>{t("dash_empty_p")}</p>
          <div className="row">
            <a className="btn btn-amber btn-lg" href={discoverFor(lang)}>{t("act_discover")}</a>
            <a className="btn btn-lg" style={{ background: "#fff", color: "var(--ink)" }} href={verifyFor(lang)}>{t("act_verify")}</a>
          </div>
        </section>
      ) : null}

      <section className="grid g4" aria-label="My VoltMira" style={{ marginBottom: "clamp(24px,4vw,40px)" }}>
        <Link className="card kpi" href={PATHS.properties}>
          <Icon name="properties" />
          <span className="label">{t("nav_properties")}</span>
          <span className="kpi-n">{counts.properties}</span>
          <span className="kpi-s">{counts.properties === 0 ? t("pr_empty_h") : t("open")}</span>
        </Link>
        <Link className="card kpi" href={PATHS.analyses}>
          <Icon name="analyses" />
          <span className="label">{t("nav_analyses")}</span>
          <span className="kpi-n">{counts.analyses}</span>
          <span className="kpi-s">{counts.analyses === 0 ? t("an_empty_h") : t("open")}</span>
        </Link>
        <Link className="card kpi" href={PATHS.reports}>
          <Icon name="reports" />
          <span className="label">{t("nav_reports")}</span>
          <span className="kpi-n">{counts.reports}</span>
          <span className="kpi-s">{counts.reports === 0 ? t("card_reports_soon") : t("open")}</span>
        </Link>
        {last ? (
          <Link className="card kpi" href={analysisPath(last.id)}>
            <Icon name="latest" />
            <span className="label">{t("card_latest")}</span>
            <span className="kpi-t">{analysisTitle(last, t, lang)}</span>
            <span className="kpi-s">{fmtDate(last.created_at, lang)}</span>
          </Link>
        ) : (
          <div className="card kpi">
            <Icon name="latest" />
            <span className="label">{t("card_latest")}</span>
            <span className="kpi-t">{t("card_latest_none")}</span>
            <span className="kpi-s">{t("card_latest_hint")}</span>
          </div>
        )}
      </section>

      {last ? (
        <section className="card card-lift stack" aria-labelledby="latest-h" style={{ marginBottom: "clamp(24px,4vw,40px)" }}>
          <div className="tags">
            <span className="chip chip-green">{t("kind_" + last.kind)}</span>
            <span className="chip chip-line">{last.property_id && names.get(last.property_id) ? names.get(last.property_id) : t("an_no_property")}</span>
          </div>
          <h2 className="h2" id="latest-h">{analysisTitle(last, t, lang)}</h2>
          <p className="fine">{t("an_saved_on", { date: fmtDate(last.created_at, lang) })}{summaryLine(last, t, lang, vt) ? `. ${summaryLine(last, t, lang, vt)}.` : ""}</p>
          {last.kind === "verify" ? <VerifyStates summary={last.summary} vt={vt} t={t} /> : <DiscoverFacts summary={last.summary} t={t} lang={lang} />}
          <div className="row"><Link className="btn btn-amber" href={analysisPath(last.id)}>{t("dash_latest_open")}</Link></div>
        </section>
      ) : null}

      <div className="grid g2" style={{ alignItems: "start" }}>
        <section className="card" aria-labelledby="recent-h">
          <h2 className="h3" id="recent-h" style={{ marginBottom: 14 }}>{t("dash_recent_h")}</h2>
          {feed.length ? (
            <ul className="act">
              {feed.map((i, n) => <li key={n}><Link href={i.href}>{i.text}</Link><time>{i.date}</time></li>)}
            </ul>
          ) : <p className="muted">{t("dash_recent_none")}</p>}
        </section>
        <section className="card stack" aria-labelledby="next-h">
          <h2 className="h3" id="next-h">{t("next_h")}</h2>
          {next ? <p>{t(next.key, next.params)}</p> : <p className="muted">{t("dash_welcome_sub")}</p>}
          <div className="row">
            <a className="btn btn-amber btn-sm" href={discoverFor(lang)}>{t("act_discover")}</a>
            <a className="btn btn-ghost btn-sm" href={verifyFor(lang)}>{t("act_verify")}</a>
            {counts.properties === 0 ? <Link className="btn btn-ghost btn-sm" href={PATHS.newProperty}>{t("pr_add")}</Link> : null}
          </div>
        </section>
      </div>
    </Shell>
  );
}
