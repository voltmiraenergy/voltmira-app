// app/my/reports/page.jsx: "My reports". Professional reports and their payment do not exist yet, so this page says exactly that: no report is for sale,
// none has been issued, and nothing here is unlocked by anything a browser could set. When reports exist, a person will see only their own (the
// reports table is readable by its owner alone and writable by nobody from a browser), and access to a document will be checked on the server.
// The prices are the planned ones, stated as planned.
import { requireMy, myContext } from "../../../lib/my/server.js";
import { tFor } from "../../../lib/my/copy.js";
import { PATHS, analysisPath } from "../../../lib/my/paths.js";
import { discoverFor, verifyFor } from "../../../lib/my/links.js";
import { fmtDate } from "../../../lib/my/views.js";
import * as repo from "../../../lib/my/repo.js";
import Link from "next/link";
import Shell, { PageHead } from "../_components/Shell.jsx";
import Icon from "../_components/Icon.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("rp_meta") };
}

export default async function ReportsPage() {
  const ctx = await requireMy(PATHS.reports);
  const { lang, db } = ctx;
  const t = tFor(lang);
  const res = await repo.listReports(db);
  const rows = res.ok ? res.rows : [];
  const plans = [
    ["rp_plan_free", "rp_price_free", "rp_avail_now", true],
    ["rp_plan_verify", "rp_price_verify", "rp_avail_soon", false],
    ["rp_plan_compare", "rp_price_compare", "rp_avail_soon", false],
  ];
  return (
    <Shell ctx={ctx} t={t} active="reports">
      <PageHead eyebrow="My VoltMira" title={t("nav_reports")} lead={t("rp_sub")} />
      {!res.ok ? <div className="note note-warn" role="alert">{t("err_unavailable")}</div> : null}

      {rows.length ? (
        <section style={{ marginBottom: "clamp(24px,4vw,40px)" }} aria-labelledby="rl-h">
          <h2 className="h2" id="rl-h" style={{ marginBottom: 14 }}>{t("rp_list_h")}</h2>
          <ul className="rows">
            {rows.map((r) => (
              <li key={r.id}>
                <Link className="rowlink" href={analysisPath(r.analysis_id)}>
                  <div>
                    <div className="tags"><span className="chip chip-green">{t("rp_type_" + r.type)}</span><span className="chip chip-line">{t("rp_status_" + r.status)}</span></div>
                    <div className="m">{fmtDate(r.created_at, lang)}</div>
                  </div>
                  <span className="go">{t("open")}<Icon name="arrow" className="ico" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="empty" style={{ marginBottom: "clamp(24px,4vw,40px)" }}>
          <Icon name="reports" className="ico ico-lg" />
          <h2 className="h2">{t("rp_soon_h")}</h2>
          <p>{t("rp_soon_p")}</p>
        </section>
      )}

      <section aria-labelledby="plans-h" className="stack">
        <h2 className="h2" id="plans-h">{t("rp_plans")}</h2>
        <ul className="grid g3">
          {plans.map(([name, price, avail, now]) => (
            <li key={name} className="card stack" style={{ alignContent: "start" }}>
              <div className="tags"><span className={`chip ${now ? "chip-green" : "chip-amber"}`}>{t(avail)}</span></div>
              <h3 className="h3">{t(name)}</h3>
              <p className="kpi-n" style={{ fontSize: "1.9rem" }}>{t(price)}</p>
            </li>
          ))}
        </ul>
        <p className="fine">{t("rp_terms")}</p>
        <div className="row">
          <a className="btn btn-amber btn-sm" href={discoverFor(lang)}>{t("act_discover")}</a>
          <a className="btn btn-ghost btn-sm" href={verifyFor(lang)}>{t("act_verify")}</a>
        </div>
      </section>
    </Shell>
  );
}
