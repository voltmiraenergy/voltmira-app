// app/my/properties/[id]/page.jsx: one property: what the person told us, the analyses saved for it, and the ways to go on (analyze it, verify an
// offer for it, change it, delete it). Everything shown is the saved record; a figure that was not given is shown as not given. A property
// profile is the person's own record, not an energy certificate, and the page says so.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMy, myContext } from "../../../../lib/my/server.js";
import { tFor, pick } from "../../../../lib/my/copy.js";
import { cleanId, PATHS, propertyPath, editPropertyPath, analysisPath } from "../../../../lib/my/paths.js";
import { discoverFor, verifyFor } from "../../../../lib/my/links.js";
import { verifyStrings } from "../../../../lib/my/verifyStrings.js";
import { analysisTitle, summaryLine, energyUseLine, fmtDate, fmtNum, unitKwh } from "../../../../lib/my/views.js";
import * as repo from "../../../../lib/my/repo.js";
import Shell, { PageHead } from "../../_components/Shell.jsx";
import Icon from "../../_components/Icon.jsx";
import PropertyActions from "../../_components/PropertyActions.jsx";
import Journey from "../../_components/Journey.jsx";
import BillTracker from "../../_components/BillTracker.jsx";
import PromiseTracker from "../../_components/PromiseTracker.jsx";
import HomeFile from "../../_components/HomeFile.jsx";
import { propertyHome, todayIso, lastMonth } from "../../../../lib/my/homeData.js";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("nav_properties") + " | VoltMira" };
}

const bare = (s) => s.replace(/\s*\([^)]*\)\s*$/, "");
const DIR_KEY = { 0: "dir_0", "-45": "dir_m45", 45: "dir_45", "-90": "dir_m90", 90: "dir_90", 180: "dir_180" };
const TILT_KEY = { 10: "tilt_10", 20: "tilt_20", 35: "tilt_35", 45: "tilt_45" };

export default async function PropertyPage({ params }) {
  const id = cleanId((await params).id);
  if (!id) notFound();
  const ctx = await requireMy(propertyPath(id));
  const { lang, db } = ctx;
  const got = await repo.getProperty(db, id);
  if (!got.ok) notFound();
  const p = got.row;
  const t = tFor(lang);
  const vt = verifyStrings(lang);
  const [an, reports, home] = await Promise.all([repo.listAnalyses(db, { from: 0, to: 49, propertyId: id }), repo.listReports(db), propertyHome(db, id)]);
  // the words the home sections need in the browser (lib/my/copy.js pick: functions cannot cross to the browser)
  const homeCopy = (...keys) => pick(lang, ...keys, "month_l", "saved_ok", "replaced_ok", "deleted_ok", "fe_*", "err_*", "delete", "cancel", "working", "loading", "save", "edit");
  const thisMonth = lastMonth();
  const analyses = an.ok ? an.rows : [];
  const ids = new Set(analyses.map((a) => a.id));
  const myReports = reports.ok ? reports.rows.filter((r) => ids.has(r.analysis_id)) : [];
  const ch = p.characteristics || {}, eq = p.equipment || {};
  const roof = [
    ch.roofAngle != null ? [t("pf_tilt"), TILT_KEY[ch.roofAngle] ? t(TILT_KEY[ch.roofAngle]) : `${fmtNum(ch.roofAngle, lang)}°`] : null,
    ch.roofAspect != null ? [t("pf_dir"), DIR_KEY[ch.roofAspect] ? t(DIR_KEY[ch.roofAspect]) : `${fmtNum(ch.roofAspect, lang)}°`] : null,
    ch.operator ? [t("pf_operator"), t("op_" + ch.operator)] : null,
    ch.daytimeUse ? [t("pf_daytime"), t("day_" + ch.daytimeUse)] : null,
  ].filter(Boolean);
  const system = [
    eq.solarKwp != null ? [bare(t("pf_solar")), `${fmtNum(eq.solarKwp, lang, 2)} kWp`] : null,
    eq.inverterKw != null ? [bare(t("pf_inverter")), `${fmtNum(eq.inverterKw, lang, 2)} kW`] : null,
    eq.batteryKwh != null ? [bare(t("pf_battery")), `${fmtNum(eq.batteryKwh, lang, 2)} ${unitKwh(lang)}`] : null,
    eq.evCharger ? [t("pf_ev"), ""] : null,
    eq.heatPump ? [t("pf_heatpump"), ""] : null,
  ].filter(Boolean);

  return (
    <Shell ctx={ctx} t={t} active="properties">
      <PageHead eyebrow={t("cat_" + p.category)} title={p.name} lead={p.location_text || undefined}>
        <div className="row">
          <a className="btn btn-amber" href={discoverFor(lang, id)}>{t("pd_analyze")}</a>
          <a className="btn btn-ghost" href={verifyFor(lang, id)}>{t("pd_verify")}</a>
          <Link className="btn btn-ghost" href={editPropertyPath(id)}>{t("edit")}</Link>
          <PropertyActions copy={pick(lang, "delete", "cancel", "pd_del_*", "err_*")} id={id} analysesCount={analyses.length} />
        </div>
      </PageHead>

      {/* where this property stands on its way to solar, and the one next step (from its own rows only) */}
      <div style={{ marginBottom: "clamp(20px,3vw,32px)" }}><Journey p={p} analyses={analyses} t={t} lang={lang} title={false} /></div>

      <div className="grid g2" style={{ alignItems: "start", marginBottom: "clamp(24px,4vw,40px)" }}>
        <section className="card stack" aria-labelledby="use-h">
          <h2 className="h3" id="use-h">{t("pd_energy")}</h2>
          <p style={{ fontSize: "1.1rem" }}>{energyUseLine(p, t, lang)}</p>
          {p.annual_kwh == null ? <p className="fine"><Link className="link" href={editPropertyPath(id)}>{t("edit")}</Link></p> : null}
        </section>
        <section className="card stack" aria-labelledby="roof-h">
          <h2 className="h3" id="roof-h">{t("pd_roof")}</h2>
          {roof.length ? <dl className="facts">{roof.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="muted">{t("none")}</p>}
        </section>
        <section className="card stack" aria-labelledby="sys-h">
          <h2 className="h3" id="sys-h">{t("pd_system")}</h2>
          {system.length ? <dl className="facts">{system.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || t("yes")}</dd></div>)}</dl> : <p className="muted">{t("pd_system_none")}</p>}
        </section>
        <section className="card stack" aria-labelledby="rep-h">
          <h2 className="h3" id="rep-h">{t("pd_reports")}</h2>
          {myReports.length ? (
            <ul className="act">{myReports.map((r) => <li key={r.id}><span>{t("rp_type_" + r.type)}</span><time>{t("rp_status_" + r.status)}</time></li>)}</ul>
          ) : <p className="muted">{t("pd_reports_none")}</p>}
        </section>
      </div>

      {/* the home after the check: bills, production against the offer, the home energy file (lib/my/home.js); left out until the database has them */}
      {home.off ? <p className="fine" style={{ marginBottom: "clamp(24px,4vw,40px)" }}>{t("home_off")}</p> : (
        <div className="home-secs">
          <BillTracker copy={homeCopy("hb_*", "cur_*")} lang={lang} propertyId={id} bills={home.bills} estimate={home.estimate} defaultMonth={thisMonth} />
          <PromiseTracker copy={homeCopy("pp_*")} lang={lang} propertyId={id} readings={home.readings} promise={home.promise} promiseReason={home.promiseReason} hasPlace={home.hasPlace} defaultMonth={thisMonth} />
          <HomeFile copy={homeCopy("hf_*")} lang={lang} propertyId={id} items={home.items} offerItems={home.offerItems} today={todayIso()} />
        </div>
      )}

      <section aria-labelledby="an-h" style={{ marginBottom: "clamp(24px,4vw,40px)" }}>
        <div className="sec-h"><h2 className="h2" id="an-h">{t("pd_analyses")}</h2></div>
        {analyses.length ? (
          <ul className="rows">
            {analyses.map((a) => (
              <li key={a.id}>
                <Link className="rowlink" href={analysisPath(a.id)}>
                  <div>
                    <div className="tags"><span className="chip chip-green">{t("kind_" + a.kind)}</span></div>
                    <div className="t">{analysisTitle(a, t, lang)}</div>
                    <div className="m">{t("an_saved_on", { date: fmtDate(a.created_at, lang) })}{summaryLine(a, t, lang, vt) ? `. ${summaryLine(a, t, lang, vt)}.` : ""}</div>
                  </div>
                  <span className="go">{t("open")}<Icon name="arrow" className="ico" /></span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="muted">{t("pd_analyses_none")}</p>}
      </section>

      <p className="fine">{t("pd_note")}</p>
      <p className="fine">{t("pd_created", { date: fmtDate(p.created_at, lang) })}. {t("pd_updated", { date: fmtDate(p.updated_at, lang) })}.</p>
      <p className="fine"><Link className="link" href={PATHS.properties}>{t("back")}</Link></p>
    </Shell>
  );
}
